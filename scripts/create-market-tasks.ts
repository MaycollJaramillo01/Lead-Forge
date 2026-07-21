import "dotenv/config";
import { getSql } from "../src/lib/db";
import { taskLocation, type ScrapeTaskPayload } from "../src/lib/tasks/service";
import { executeScrapeTask } from "../src/lib/tasks/runner";

// Nicho del día (Cleaning) en 3 mercados por país que el sistema ya conoce.
const INDUSTRY = "cleaning";

const TASKS: ScrapeTaskPayload[] = [
  { provider: "overpass", industry: INDUSTRY, country: "US", city: "Los Angeles", state: "CA" },
  { provider: "overpass", industry: INDUSTRY, country: "US", city: "Houston", state: "TX" },
  { provider: "overpass", industry: INDUSTRY, country: "US", city: "Miami", state: "FL" },
  { provider: "overpass", industry: INDUSTRY, country: "GB", city: "London", state: "Greater London" },
  { provider: "overpass", industry: INDUSTRY, country: "GB", city: "Manchester", state: "Greater Manchester" },
  { provider: "overpass", industry: INDUSTRY, country: "GB", city: "Birmingham", state: "West Midlands" },
];

type Sql = ReturnType<typeof getSql>;

/**
 * Idempotent per location: reuses a recent row (e.g. a failed-enqueue one) so we
 * never accumulate duplicates, and only inserts when none exists. Returns the id
 * of a 'queued' task ready for synchronous execution.
 */
async function ensureQueuedTask(sql: Sql, task: ScrapeTaskPayload): Promise<string> {
  const location = taskLocation(task);
  const existing = (await sql`
    SELECT id::text AS id
    FROM scrape_tasks
    WHERE keyword = ${INDUSTRY} AND location = ${location} AND provider = 'overpass'
      AND status <> 'completed'
      AND created_at >= NOW() - INTERVAL '60 minutes'
    ORDER BY created_at DESC
    LIMIT 1
  `) as Array<{ id: string }>;

  if (existing.length) {
    const id = existing[0].id;
    await sql`
      UPDATE scrape_tasks
      SET status = 'queued', review_reason = NULL, finished_at = NULL, request_payload = ${JSON.stringify(task)}::jsonb
      WHERE id = ${id}
    `;
    return id;
  }

  const inserted = (await sql`
    INSERT INTO scrape_tasks (keyword, location, provider, status, sources, request_payload)
    VALUES (${INDUSTRY}, ${location}, 'overpass', 'queued', ARRAY['openstreetmap','geoapify'], ${JSON.stringify(task)}::jsonb)
    RETURNING id::text AS id
  `) as Array<{ id: string }>;
  return inserted[0].id;
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required (revisa el .env cargado).");
  }
  const sql = getSql();
  const results: Array<Record<string, unknown>> = [];

  for (const task of TASKS) {
    const id = await ensureQueuedTask(sql, task);
    try {
      const result = await executeScrapeTask(id);
      results.push({ country: task.country, city: task.city, taskId: id, status: result.status, leads: result.leadsCount });
      console.log(`OK  ${task.country} · ${task.city} [${id}] -> ${result.leadsCount} leads`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      results.push({ country: task.country, city: task.city, taskId: id, status: "error", error: message });
      console.log(`ERR ${task.country} · ${task.city} [${id}] -> ${message}`);
    }
  }

  const completed = results.filter((r) => r.status === "completed").length;
  const totalLeads = results.reduce((sum, r) => sum + (Number(r.leads) || 0), 0);
  console.log(JSON.stringify({ ranAt: new Date().toISOString(), completed, totalLeads, total: TASKS.length, results }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
