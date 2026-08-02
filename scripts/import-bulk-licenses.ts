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
  {
    id: "fl-dbpr-cosmetology",
    url: "https://www2.myfloridalicense.com/sto/file_download/extracts/cosmetology.csv",
    country: "US",
    columns: { name: 4, category: 2, licenseNumber: 3, address: 5, cityStateZip: 7 },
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
    const rows = parseCsvRows(body, source.hasHeader);
    console.log(JSON.stringify({ source: source.id, step: "parsed", rows: rows.length }));

    let total = 0;
    for (const industry of INDUSTRIES) {
      const leads = mapCsvRowsToLeads(rows, source, industry.slug);
      if (!leads.length) continue;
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
