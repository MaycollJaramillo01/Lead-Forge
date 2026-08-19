/**
 * Volume capture batch: fans out city × industry scrape tasks and executes
 * them directly (no Inngest — same executeScrapeTask the queue uses), sized
 * for the 2,000 leads/day goal. Dense storefront industries × large markets
 * is where the volume is; a small chamber directory yields tens, a full-city
 * Overpass query for restaurants yields hundreds.
 *
 *   npm run leads:volume-batch                          # todas las subcuentas con perfil
 *   npm run leads:volume-batch -- --workspace=fds-uk    # solo una
 *   npm run leads:volume-batch -- --cities=6 --industries=5 --concurrency=2
 *
 * Cada subcuenta corre su propio perfil (país + mercados + rubros) de
 * WORKSPACE_CAPTURE_PROFILES: son clientes distintos y no comparten mercado.
 * Antes este script insertaba las tareas SIN workspace_id, así que el runner
 * las mataba con "no tiene subcuenta asignada" y la corrida entera rendía 0.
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
  workspace: string;
  city: string;
  state: string;
  industry: string;
  taskId: string;
  status: "completed" | "error";
  leads: number;
  elapsedMs: number;
  error?: string;
}

function numberArg(name: string, fallback: number, min: number, max: number): number {
  const prefix = `--${name}=`;
  const raw = process.argv.find((value) => value.startsWith(prefix))?.slice(prefix.length);
  const value = Number(raw ?? fallback);
  return Number.isFinite(value) ? Math.max(min, Math.min(max, Math.trunc(value))) : fallback;
}

function stringArg(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((value) => value.startsWith(prefix))?.slice(prefix.length);
}

async function main() {
  const [{ getSql }, { executeScrapeTask }, volume, { listWorkspaces }] = await Promise.all([
    import("../src/lib/db"),
    import("../src/lib/tasks/runner"),
    import("../src/lib/markets/volumeBatch"),
    import("../src/lib/workspaces"),
  ]);
  const { buildVolumeCombos, volumeDayNumber, WORKSPACE_CAPTURE_PROFILES } = volume;
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");

  const cityCount = numberArg("cities", 10, 1, 50);
  const industryCount = numberArg("industries", 8, 1, 50);
  // One public Overpass server melts above ~3 concurrent (55% errors measured
  // at 6 against a single endpoint). The provider now round-robins tasks
  // across 3 public instances, so total concurrency ~6 keeps each server at
  // a polite ~2. Raise past that only with a self-hosted instance
  // (docs/overpass-self-hosting.md), which removes the ceiling entirely.
  const concurrency = numberArg("concurrency", 6, 1, 8);
  // Rotate the window by day so consecutive daily runs hit fresh combos.
  // El tope era 10.000 y el número de día UTC ya va por ~20.684: el clamp
  // dejaba el offset clavado en 10.000 para siempre, así que el script
  // reencolaba SIEMPRE las mismas 80 combinaciones y la ventana de dedupe de
  // 30 días las devolvía en cero. El cron nunca tuvo el problema porque pasa
  // volumeDayNumber() sin clampear.
  const offset = numberArg("offset", volumeDayNumber(), 0, 1_000_000);
  const onlySlug = stringArg("workspace");

  const workspaces = (await listWorkspaces()).filter((workspace) =>
    WORKSPACE_CAPTURE_PROFILES[workspace.slug] && (!onlySlug || workspace.slug === onlySlug),
  );
  if (!workspaces.length) {
    throw new Error(
      onlySlug
        ? `La subcuenta "${onlySlug}" no existe o no tiene perfil de captura.`
        : "Ninguna subcuenta tiene perfil de captura.",
    );
  }

  const sql = getSql();
  const startedAt = Date.now();

  interface Unit {
    workspaceId: string;
    slug: string;
    city: string;
    state: string;
    industry: string;
    country: string;
  }
  const units: Unit[] = [];
  for (const workspace of workspaces) {
    const profile = WORKSPACE_CAPTURE_PROFILES[workspace.slug];
    for (const combo of buildVolumeCombos({
      cities: cityCount,
      industries: industryCount,
      offset,
      markets: profile.markets,
      industryList: profile.industries,
    })) {
      units.push({
        ...combo,
        workspaceId: workspace.id,
        slug: workspace.slug,
        country: profile.country,
      });
    }
  }
  console.log(JSON.stringify({
    batch: "volume",
    workspaces: workspaces.map((w) => w.slug),
    tasks: units.length,
    concurrency,
  }));

  const taskIds: string[] = [];
  for (const unit of units) {
    const payload = {
      provider: "overpass",
      industry: unit.industry,
      city: unit.city,
      // España no lleva provincia: un state inexistente deja el área vacía.
      state: unit.state || undefined,
      country: unit.country,
      workspaceId: unit.workspaceId,
    };
    const rows = await sql`
      INSERT INTO scrape_tasks (keyword, location, provider, status, sources, request_payload, workspace_id)
      VALUES (
        ${`${unit.industry} · volumen`},
        ${[unit.city, unit.state].filter(Boolean).join(", ")},
        'overpass', 'queued',
        ARRAY['openstreetmap', 'chamber_directory', 'structured_data'],
        ${JSON.stringify(payload)}::jsonb,
        ${unit.workspaceId}
      )
      RETURNING id::text AS id
    `;
    taskIds.push(String((rows as Array<Record<string, unknown>>)[0].id));
  }

  let cursor = 0;
  const results: BatchResult[] = [];
  async function worker() {
    while (cursor < units.length) {
      const index = cursor++;
      const unit = units[index];
      const taskId = taskIds[index];
      const taskStart = Date.now();
      const base = {
        workspace: unit.slug,
        city: unit.city,
        state: unit.state,
        industry: unit.industry,
        taskId,
      };
      try {
        const result = await executeScrapeTask(taskId);
        results.push({
          ...base,
          status: "completed",
          leads: result.leadsCount,
          elapsedMs: Date.now() - taskStart,
        });
      } catch (error) {
        results.push({
          ...base,
          status: "error",
          leads: 0,
          elapsedMs: Date.now() - taskStart,
          error: error instanceof Error ? error.message.slice(0, 200) : String(error),
        });
      }
      const done = results.length;
      if (done % 5 === 0 || done === units.length) {
        console.log(JSON.stringify({
          progress: `${done}/${units.length}`,
          leadsSoFar: results.reduce((sum, r) => sum + r.leads, 0),
          errors: results.filter((r) => r.status === "error").length,
          minutes: Math.round((Date.now() - startedAt) / 6000) / 10,
        }));
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const errors = results.filter((r) => r.status === "error");
  const byWorkspace = workspaces.map((workspace) => {
    const own = results.filter((r) => r.workspace === workspace.slug);
    return {
      workspace: workspace.slug,
      tasks: own.length,
      leads: own.reduce((sum, r) => sum + r.leads, 0),
      errors: own.filter((r) => r.status === "error").length,
    };
  });
  console.log(JSON.stringify({
    complete: true,
    tasks: units.length,
    totalLeads: results.reduce((sum, r) => sum + r.leads, 0),
    byWorkspace,
    errorRate: Math.round((errors.length / results.length) * 100) / 100,
    elapsedMinutes: Math.round((Date.now() - startedAt) / 6000) / 10,
    topCombos: [...results].sort((a, b) => b.leads - a.leads).slice(0, 15)
      .map((r) => ({ combo: `${r.workspace} · ${r.industry} @ ${r.city}`, leads: r.leads })),
    errors: errors.slice(0, 10)
      .map((r) => ({ combo: `${r.workspace} · ${r.industry} @ ${r.city}`, error: r.error })),
  }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
