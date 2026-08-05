import { getSql } from "../src/lib/db";
import { taskLocation, type ScrapeTaskPayload } from "../src/lib/tasks/service";
import { executeScrapeTask } from "../src/lib/tasks/runner";

/**
 * Captura de hospitalidad en España para una subcuenta.
 *
 * Uso:
 *   tsx --env-file=.env scripts/run-spain-hospitality.ts <slug-subcuenta> [ciudad...]
 *
 * Corre sincrónico (no depende de Inngest), igual que create-market-tasks.ts.
 * El filtro de cadenas de src/lib/markets/chains.ts se aplica dentro del runner,
 * así que las franquicias hoteleras no llegan a persistirse.
 */
const INDUSTRIES = ["hotels", "hostales", "campings", "resorts"] as const;

/**
 * Mercados turísticos densos. Va solo la ciudad, sin provincia: el nombre OSM
 * de varias provincias españolas es bilingüe ("Alacant / Alicante") y un nombre
 * que no existe deja el área vacía y devuelve 0 leads. La consulta ya queda
 * acotada a España por el área ISO3166-1.
 */
const DEFAULT_CITIES = [
  "Barcelona", "Madrid", "Málaga", "Marbella", "Benidorm", "Alicante",
  "Valencia", "Palma", "Las Palmas de Gran Canaria", "Santa Cruz de Tenerife",
  "Sevilla", "Granada", "Salou", "Girona",
];

type Sql = ReturnType<typeof getSql>;

async function resolveWorkspaceId(sql: Sql, slug: string): Promise<string> {
  const rows = (await sql`SELECT id::text AS id FROM workspaces WHERE slug = ${slug} LIMIT 1`) as Array<{ id: string }>;
  if (!rows.length) throw new Error(`No existe la subcuenta "${slug}".`);
  return rows[0].id;
}

/** Idempotente por ubicación+industria: reusa una tarea reciente en vez de duplicar. */
async function ensureQueuedTask(sql: Sql, task: ScrapeTaskPayload): Promise<string> {
  const location = taskLocation(task);
  const existing = (await sql`
    SELECT id::text AS id
    FROM scrape_tasks
    WHERE keyword = ${task.industry} AND location = ${location} AND provider = 'overpass'
      AND workspace_id = ${task.workspaceId!}
      AND status <> 'completed'
      AND created_at >= NOW() - INTERVAL '60 minutes'
    ORDER BY created_at DESC
    LIMIT 1
  `) as Array<{ id: string }>;

  if (existing.length) {
    await sql`
      UPDATE scrape_tasks
      SET status = 'queued', review_reason = NULL, finished_at = NULL,
          request_payload = ${JSON.stringify(task)}::jsonb
      WHERE id = ${existing[0].id}
    `;
    return existing[0].id;
  }

  const inserted = (await sql`
    INSERT INTO scrape_tasks (keyword, location, provider, status, sources, request_payload, workspace_id)
    VALUES (${task.industry}, ${location}, 'overpass', 'queued',
            ARRAY['openstreetmap'], ${JSON.stringify(task)}::jsonb, ${task.workspaceId!})
    RETURNING id::text AS id
  `) as Array<{ id: string }>;
  return inserted[0].id;
}

async function main() {
  const [slug, ...cityArgs] = process.argv.slice(2);
  if (!slug) throw new Error("Uso: run-spain-hospitality.ts <slug-subcuenta> [ciudad...]");
  const cities = cityArgs.length ? cityArgs : DEFAULT_CITIES;

  const sql = getSql();
  const workspaceId = await resolveWorkspaceId(sql, slug);
  const results: Array<Record<string, unknown>> = [];

  for (const city of cities) {
    for (const industry of INDUSTRIES) {
      const task: ScrapeTaskPayload = { provider: "overpass", industry, country: "ES", city, workspaceId };
      const id = await ensureQueuedTask(sql, task);
      try {
        const result = await executeScrapeTask(id);
        results.push({ city, industry, taskId: id, status: result.status, leads: result.leadsCount });
        console.log(`OK  ${city} · ${industry} -> ${result.leadsCount} leads`);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        results.push({ city, industry, taskId: id, status: "error", error: message });
        console.log(`ERR ${city} · ${industry} -> ${message}`);
      }
    }
  }

  const totalLeads = results.reduce((sum, r) => sum + (Number(r.leads) || 0), 0);
  const failed = results.filter((r) => r.status === "error").length;
  console.log(`\nRESUMEN: ${totalLeads} leads · ${results.length - failed}/${results.length} tareas OK`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
