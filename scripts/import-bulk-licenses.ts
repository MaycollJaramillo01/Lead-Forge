import "dotenv/config";
import axios from "axios";
import { getSql } from "@/lib/db";
import { INDUSTRIES } from "@/lib/industry/map";
import { mapCsvRowsToLeads, parseCsvRows, type BulkCsvSource } from "@/lib/providers/bulkCsv";
import { ingestDiscoveredLeads } from "@/lib/tasks/runner";

/**
 * One-shot/periodic bulk import from a state or county open-data license
 * extract — a single CSV download replaces thousands of paginated HTML
 * requests. Run with: npx tsx --env-file=.env scripts/import-bulk-licenses.ts
 * [--source=<id>]
 *
 * Verified during research (see docs/no-api-scraping.md):
 * - Florida DBPR publishes free per-board CSV extracts, discoverable from
 *   each board's own myfloridalicense.com/{board}/public-records/ page —
 *   filenames are NOT a guessable pattern across boards, each was found by
 *   visiting that page.
 * - CAUTION: the cosmetology extract below lists INDIVIDUAL practitioner
 *   licenses (a person's name + address on file with the state), not
 *   salon/establishment licenses. That's a person, not a business — treat
 *   this source as a low-confidence starting point, not a clean lead list,
 *   until DBPR's establishment-level extract (if one exists) is confirmed
 *   and swapped in.
 * - Texas TDLR has a real, daily-updated dataset on the Socrata-based
 *   Texas Open Data Portal (data.texas.gov, id 7358-krk7), but the portal
 *   returned HTTP 403 to every request from the research sandbox — likely a
 *   WAF blocking datacenter IP ranges. Untested from this deployment; add it
 *   here once confirmed reachable.
 */
const BULK_SOURCES: BulkCsvSource[] = [
  // RETIRADA la fuente fl-dbpr-cosmetology: eran licencias de PERSONAS
  // físicas (nombre + domicilio particular), no de establecimientos — el
  // pasivo de datos personales más claro que podía entrar a la base
  // (FDBR/leyes estatales de EE. UU.). Verificado el 2026-08-03 que nunca
  // se importó (0 filas con source bulk_csv:fl-dbpr-cosmetology). Solo
  // reincorporar una fuente de Florida cuando sea el extracto a nivel de
  // ESTABLECIMIENTO, y documentando la base legal en docs/data-retention.md.
  /**
   * Toronto, licencias comerciales (open.toronto.ca, portal CKAN). La mejor
   * fuente masiva verificada hasta ahora: descargada y medida el 2026-08-02
   * sobre el archivo real —159.459 filas, 37.522 vigentes, y 13.742 de esas
   * con teléfono (37%). `skipWhenFilled` apunta a "Cancel Date": sin ese
   * filtro entrarían las 121.937 canceladas.
   *
   * Columnas (con encabezado): 0 _id, 1 Category, 2 Licence No.,
   * 3 Operating Name, 4 Issued, 5 Client Name, 6 Business Phone,
   * 8 Licence Address Line 1, 9 Line 2 ("TORONTO, ON"), 10 Line 3 (postal),
   * 17 Cancel Date.
   */
  {
    id: "toronto-business-licences",
    url: "https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/57b2285f-4f80-45fb-ae3e-41a02c3a137f/resource/54bddc5e-92d9-4102-89c1-43e82f8f4d2d/download/business-licences-data.csv",
    country: "CA",
    hasHeader: true,
    skipWhenFilled: 17,
    columns: {
      name: 3,
      category: 1,
      licenseNumber: 2,
      phone: 6,
      address: 8,
      cityState: 9,
      zip: 10,
    },
  },
];

const MAX_DOWNLOAD_BYTES = 200_000_000; // safety cap, not a real-world file size we've seen

async function downloadCsv(url: string): Promise<string> {
  const res = await axios.get<string>(url, {
    responseType: "text",
    timeout: 120_000,
    maxContentLength: MAX_DOWNLOAD_BYTES,
    maxBodyLength: MAX_DOWNLOAD_BYTES,
    headers: { "User-Agent": "LeadForgeBot/1.0 (+bulk-import)" },
  });
  return res.data;
}

async function createImportTask(source: BulkCsvSource): Promise<string> {
  const sql = getSql();
  const rows = await sql`
    INSERT INTO scrape_tasks (keyword, location, provider, status, sources, request_payload)
    VALUES (
      ${`Bulk import: ${source.id}`}, ${source.country}, 'bulk_csv_import', 'running',
      ${[source.id]}::text[], ${JSON.stringify({ sourceId: source.id, url: source.url })}::jsonb
    )
    RETURNING id
  `;
  const [task] = rows as Array<Record<string, unknown>>;
  return String(task.id);
}

async function finishImportTask(taskId: string, leadsCount: number, error?: string): Promise<void> {
  const sql = getSql();
  await sql`
    UPDATE scrape_tasks
    SET status = ${error ? "error" : "completed"}, leads_count = ${leadsCount},
        review_reason = ${error ?? null}, finished_at = NOW()
    WHERE id = ${taskId}
  `;
}

async function importSource(source: BulkCsvSource): Promise<void> {
  console.log(JSON.stringify({ source: source.id, step: "downloading", url: source.url }));
  const taskId = await createImportTask(source);
  try {
    const body = await downloadCsv(source.url);
    const rows = parseCsvRows(body, source.hasHeader, source.delimiter);
    console.log(JSON.stringify({ source: source.id, step: "parsed", rows: rows.length }));

    // Un mismo negocio puede matchear varios rubros ("Alpine Roofing" con
    // licencia de PUBLIC GARAGE cae en roofing y en auto_repair). Se queda con
    // el primero: INDUSTRIES lista los oficios específicos antes que las
    // categorías amplias, y así no se importa dos veces el mismo registro.
    const claimed = new Set<string>();
    let total = 0;
    for (const industry of INDUSTRIES) {
      const leads = mapCsvRowsToLeads(rows, source, industry.slug)
        .filter((lead) => !claimed.has(lead.source_id));
      if (!leads.length) continue;
      leads.forEach((lead) => claimed.add(lead.source_id));
      const persisted = await ingestDiscoveredLeads(taskId, leads);
      total += persisted;
      console.log(JSON.stringify({ source: source.id, industry: industry.slug, matched: leads.length, persisted }));
    }

    await finishImportTask(taskId, total);
    console.log(JSON.stringify({ source: source.id, step: "done", totalPersisted: total }));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await finishImportTask(taskId, 0, message);
    console.error(JSON.stringify({ source: source.id, step: "failed", error: message }));
  }
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required for bulk import");
  }
  const requestedId = process.argv.find((arg) => arg.startsWith("--source="))?.slice("--source=".length);
  const sources = requestedId ? BULK_SOURCES.filter((s) => s.id === requestedId) : BULK_SOURCES;
  if (!sources.length) {
    throw new Error(
      requestedId ? `No hay una fuente configurada con id "${requestedId}"` : "No hay fuentes bulk configuradas",
    );
  }
  for (const source of sources) await importSource(source);
}

if (process.env.NODE_ENV !== "test") {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
