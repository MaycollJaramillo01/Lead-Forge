/**
 * Volume capture batch: fans out city × industry scrape tasks and executes
 * them directly (no Inngest — same executeScrapeTask the queue uses), sized
 * for the 2,000 leads/day goal. Dense storefront industries × large Latino
 * markets is where the volume is; a small chamber directory yields tens,
 * a full-city Overpass query for restaurants yields hundreds.
 *
 *   npm run leads:volume-batch                        # default 10 cities × 8 industries
 *   npm run leads:volume-batch -- --cities=6 --industries=5 --concurrency=2
 *
 * Re-running the same combo within SCRAPE_DEDUP_DAYS (30) yields ~0 by
 * design — the dedup window guarantees no repeated businesses, so daily
 * volume comes from rotating combos (--offset advances the rotation, or just
 * let the day number rotate it automatically).
 */

// Audits are the slow part (~15-60s per site) and cap out at 50/task; at
// volume they'd stretch an 80-task batch into hours. Capture now, audit
// later (the UI's re-analyze button / enrichment cron cover it).
process.env.LEAD_AUDIT_LIMIT = "0";

interface BatchResult {
  city: string;
  state: string;
  industry: string;
  taskId: string;
  status: "completed" | "error";
  leads: number;
  elapsedMs: number;
  error?: string;
}

/**
 * Large markets with strong Latino presence (superset of
 * LATINO_CONSTRUCTION_MARKETS — same ACS B03003 rationale), ordered by size.
 * More cities than the daily cron uses on purpose: the rotation needs room
 * so the 30-day dedup window doesn't starve daily volume.
 */
const VOLUME_MARKETS = [
  { city: "Houston", state: "TX" },
  { city: "Los Angeles", state: "CA" },
  { city: "San Antonio", state: "TX" },
  { city: "Dallas", state: "TX" },
  { city: "Phoenix", state: "AZ" },
  { city: "Chicago", state: "IL" },
  { city: "Miami", state: "FL" },
  { city: "El Paso", state: "TX" },
  { city: "Las Vegas", state: "NV" },
  { city: "Albuquerque", state: "NM" },
  { city: "Fresno", state: "CA" },
  { city: "Austin", state: "TX" },
  { city: "Fort Worth", state: "TX" },
  { city: "Tucson", state: "AZ" },
  { city: "Sacramento", state: "CA" },
  { city: "San Diego", state: "CA" },
  { city: "Orlando", state: "FL" },
  { city: "Tampa", state: "FL" },
  { city: "Denver", state: "CO" },
  { city: "San Jose", state: "CA" },
] as const;

/** Densest OSM categories first — these carry the volume; trades follow. */
const VOLUME_INDUSTRIES = [
  "restaurants",
  "beauty",
  "auto_repair",
  "bakeries",
  "clothing_boutiques",
  "dental",
  "furniture",
  "jewelry",
  "used_car_sales",
  "florists",
  "cleaning",
  "contractors",
  "landscaping",
  "plumbing",
  "roofing",
  "tire_shops",
] as const;

function numberArg(name: string, fallback: number, min: number, max: number): number {
  const prefix = `--${name}=`;
  const raw = process.argv.find((value) => value.startsWith(prefix))?.slice(prefix.length);
  const value = Number(raw ?? fallback);
  return Number.isFinite(value) ? Math.max(min, Math.min(max, Math.trunc(value))) : fallback;
}

async function main() {
  const [{ getSql }, { executeScrapeTask }] = await Promise.all([
    import("../src/lib/db"),
    import("../src/lib/tasks/runner"),
  ]);
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");

  const cityCount = numberArg("cities", 10, 1, VOLUME_MARKETS.length);
  const industryCount = numberArg("industries", 8, 1, VOLUME_INDUSTRIES.length);
  // One public Overpass server melts above ~3 concurrent (55% errors measured
  // at 6 against a single endpoint). The provider now round-robins tasks
  // across 3 public instances, so total concurrency ~6 keeps each server at
  // a polite ~2. Raise past that only with a self-hosted instance
  // (docs/overpass-self-hosting.md), which removes the ceiling entirely.
  const concurrency = numberArg("concurrency", 6, 1, 8);
  // Rotate the window by day so consecutive daily runs hit fresh combos.
  const dayNumber = Math.floor(Date.now() / 86_400_000);
  const offset = numberArg("offset", dayNumber, 0, 10_000);

  const combos: Array<{ city: string; state: string; industry: string }> = [];
  for (let c = 0; c < cityCount; c += 1) {
    const market = VOLUME_MARKETS[(offset + c) % VOLUME_MARKETS.length];
    for (let i = 0; i < industryCount; i += 1) {
      const industry = VOLUME_INDUSTRIES[(offset + i) % VOLUME_INDUSTRIES.length];
      combos.push({ city: market.city, state: market.state, industry });
    }
  }

  const sql = getSql();
  const startedAt = Date.now();
  console.log(JSON.stringify({ batch: "volume", tasks: combos.length, concurrency }));

  const taskIds: string[] = [];
  for (const combo of combos) {
    const rows = await sql`
      INSERT INTO scrape_tasks (keyword, location, provider, status, sources, request_payload)
      VALUES (
        ${`${combo.industry} · volumen`}, ${`${combo.city}, ${combo.state}`}, 'overpass', 'queued',
        ARRAY['openstreetmap', 'chamber_directory', 'structured_data'],
        ${JSON.stringify({ provider: "overpass", industry: combo.industry, city: combo.city, state: combo.state, country: "US" })}::jsonb
      )
      RETURNING id::text AS id
    `;
    taskIds.push(String((rows as Array<Record<string, unknown>>)[0].id));
  }

  let cursor = 0;
  const results: BatchResult[] = [];
  async function worker() {
    while (cursor < combos.length) {
      const index = cursor++;
      const combo = combos[index];
      const taskId = taskIds[index];
      const taskStart = Date.now();
      try {
        const result = await executeScrapeTask(taskId);
        results.push({ ...combo, taskId, status: "completed", leads: result.leadsCount, elapsedMs: Date.now() - taskStart });
      } catch (error) {
        results.push({
          ...combo, taskId, status: "error", leads: 0, elapsedMs: Date.now() - taskStart,
          error: error instanceof Error ? error.message.slice(0, 200) : String(error),
        });
      }
      const done = results.length;
      if (done % 5 === 0 || done === combos.length) {
        console.log(JSON.stringify({
          progress: `${done}/${combos.length}`,
          leadsSoFar: results.reduce((sum, r) => sum + r.leads, 0),
          errors: results.filter((r) => r.status === "error").length,
          minutes: Math.round((Date.now() - startedAt) / 6000) / 10,
        }));
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const totalLeads = results.reduce((sum, r) => sum + r.leads, 0);
  const errors = results.filter((r) => r.status === "error");
  const topCombos = [...results].sort((a, b) => b.leads - a.leads).slice(0, 15)
    .map((r) => ({ combo: `${r.industry} @ ${r.city}`, leads: r.leads }));
  console.log(JSON.stringify({
    complete: true,
    tasks: combos.length,
    totalLeads,
    errorRate: Math.round((errors.length / results.length) * 100) / 100,
    elapsedMinutes: Math.round((Date.now() - startedAt) / 6000) / 10,
    topCombos,
    errors: errors.slice(0, 10).map((r) => ({ combo: `${r.industry} @ ${r.city}`, error: r.error })),
  }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
