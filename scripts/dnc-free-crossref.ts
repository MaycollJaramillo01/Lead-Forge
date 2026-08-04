#!/usr/bin/env tsx
/**
 * DNC Cross-Reference (Free Tier) - Parallel batches
 * neon no tiene unsafe(); usa template literals. Ejecuta 100 updates en paralelo por lote.
 */

import { neon } from "@neondatabase/serverless";
import { readFileSync, existsSync } from "fs";
import { parse } from "csv-parse/sync";

const db = neon(process.env.DATABASE_URL!);
const BATCH_SIZE = 5000;
const PARALLEL_CHUNK = 5;

function loadTPSUK(): Set<string> {
  const path = "/tmp/tps-uk.csv";
  if (!existsSync(path)) { console.warn("[TPS UK] Sin /tmp/tps-uk.csv"); return new Set(); }
  const csv = readFileSync(path, "utf-8");
  const records = parse(csv, { columns: true, skip_empty_lines: true });
  const set = new Set(records.map((r: any) => normalizeE164(r.number || r.phone || r.tel || r.Telephone_Number)));
  console.log(`[TPS UK] ${set.size} números`);
  return set;
}

function loadDNCLCanada(): Set<string> {
  const path = "/tmp/dncl-ca.csv";
  if (!existsSync(path)) return new Set();
  const csv = readFileSync(path, "utf-8");
  const records = parse(csv, { columns: true, skip_empty_lines: true });
  const set = new Set(records.map((r: any) => normalizeE164(r.phone || r.number || r.Telephone)));
  console.log(`[DNCL CA] ${set.size} números`);
  return set;
}

function normalizeE164(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("1") && digits.length === 11) return `+${digits}`;
  if (digits.startsWith("44") && digits.length >= 12) return `+${digits}`;
  if (digits.startsWith("1") && digits.length === 10) return `+1${digits}`;
  return digits.length >= 10 ? `+${digits}` : raw;
}

async function getTotalPending(): Promise<number> {
  const r = await db`SELECT COUNT(*)::int AS c FROM leads WHERE phone_e164 IS NOT NULL AND dnc_status = 'not_checked' AND country IN ('US','CA','GB')`;
  return Number(r[0]?.c ?? 0);
}

async function getBatch(): Promise<Array<{ phone_e164: string; country: string }>> {
  const rows = await db`
    SELECT phone_e164, country
    FROM leads
    WHERE phone_e164 IS NOT NULL AND dnc_status = 'not_checked' AND country IN ('US','CA','GB')
    ORDER BY created_at DESC
    LIMIT ${BATCH_SIZE}
  `;
  return rows.map((r: any) => ({ phone_e164: r.phone_e164, country: r.country }));
}

async function updateChunk(updates: Array<{ phone: string; status: string; source: string }>) {
  for (const { phone, status, source } of updates) {
    await db`
      UPDATE leads SET
        dnc_status = ${status},
        dnc_checked_at = NOW(),
        dnc_source = ${source}
      WHERE phone_e164 = ${phone}
    `;
  }

  for (const { phone, status } of updates.filter(u => u.status === "flagged")) {
    await db`
      INSERT INTO contact_suppressions (contact_type, contact_value, reason)
      VALUES ('phone', ${phone}, 'DNC registry')
      ON CONFLICT (contact_type, contact_value) DO NOTHING
    `;
  }
}

async function main() {
  console.log("=== DNC Cross-Reference (Parallel) ===");

  const tpsUK = loadTPSUK();
  const dnclCA = loadDNCLCanada();
  const ftcAreaCodes = new Set((process.env.FTC_DNC_AREA_CODES || "").split(",").filter(Boolean));
  if (ftcAreaCodes.size) console.log(`[FTC DNC] Area codes: ${Array.from(ftcAreaCodes).join(", ")}`);

  const total = await getTotalPending();
  console.log(`Leads pendientes: ${total}`);

  let processed = 0, flagged = 0, cleared = 0;

  while (true) {
    const batch = await getBatch();
    if (!batch.length) break;

    // Build updates array
    const updates: Array<{ phone: string; status: string; source: string }> = [];

    for (const { phone_e164, country } of batch) {
      let status = "clear";
      let source = "free-crossref";

      if (country === "GB" && tpsUK.has(phone_e164)) { status = "flagged"; source = "TPS-UK"; }
      else if (country === "CA" && dnclCA.has(phone_e164)) { status = "flagged"; source = "DNCL-CA"; }
      else if (country === "US" && ftcAreaCodes.size) {
        const ac = phone_e164.slice(2, 5);
        if (ftcAreaCodes.has(ac)) { /* TODO real FTC check */ }
      }

      const internal = await db`SELECT 1 FROM contact_suppressions WHERE contact_type = 'phone' AND contact_value = ${phone_e164}`;
      if (internal.length) { status = "flagged"; source = "internal-optout"; }

      updates.push({ phone: phone_e164, status, source });
      status === "flagged" ? flagged++ : cleared++;
    }

    // Execute in parallel chunks of 100
    for (let i = 0; i < updates.length; i += PARALLEL_CHUNK) {
      const chunk = updates.slice(i, i + PARALLEL_CHUNK);
      await updateChunk(chunk);
      await new Promise(r => setTimeout(r, 20));
    }

    processed += batch.length;
    console.log(`Lote: ${batch.length} | Total: ${processed} | Flagged: ${flagged} | Clear: ${cleared}`);

    if (batch.length < BATCH_SIZE) break;
    await new Promise(r => setTimeout(r, 50));
  }

  console.log(`=== Fin === Procesados: ${processed} | Flagged: ${flagged} | Clear: ${cleared}`);
}

main().catch(e => { console.error(e); process.exit(1); });