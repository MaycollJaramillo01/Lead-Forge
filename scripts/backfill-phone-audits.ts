/**
 * Recupera teléfonos auditando sitios de leads que tienen web pero no
 * teléfono. Existe porque la auditoría de captura está topada a 20 sitios por
 * tarea (tope 50) y el volumen la deja atrás — medido en Reino Unido:
 * Birmingham capturó 1.627 restaurantes en una tarea, o sea 1,2% de cobertura
 * de auditoría. Ese volumen es convertible: el sitio oficial suele publicar
 * el teléfono, y este barrido lo adopta igual que lo hace la captura
 * (phone_source = official_website).
 *
 *   npx tsx --env-file=.env scripts/backfill-phone-audits.ts
 *   npx tsx --env-file=.env scripts/backfill-phone-audits.ts -- --limit=200 --country=GB --concurrency=3
 */
import { runAudit } from "../src/lib/audit";
import { getSql } from "../src/lib/db";
import { normalizePhone } from "../src/lib/normalize";
import { resolveLeadTimeZone } from "../src/lib/outreach/channel";
import type { SupportedCountry } from "../src/lib/providers/types";

function numberArg(name: string, fallback: number, min: number, max: number): number {
  const raw = process.argv.find((v) => v.startsWith(`--${name}=`))?.slice(name.length + 3);
  const value = Number(raw ?? fallback);
  return Number.isFinite(value) ? Math.max(min, Math.min(max, Math.trunc(value))) : fallback;
}

interface Candidate {
  id: string; website: string; country: string; region: string | null;
  city: string | null; latitude: number | null; longitude: number | null;
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  const sql = getSql();
  const limit = numberArg("limit", 100, 1, 1_000);
  // La auditoría llama PageSpeed: más de 2-3 en paralelo tropieza su cuota por minuto.
  const concurrency = numberArg("concurrency", 2, 1, 4);
  const countryArg = process.argv.find((v) => v.startsWith("--country="))?.slice("--country=".length).toUpperCase() ?? null;

  const rows = (await sql`
    SELECT id::text AS id, website, COALESCE(country, 'US') AS country, region, city, latitude, longitude
    FROM leads
    WHERE phone_e164 IS NULL
      AND NULLIF(TRIM(website), '') IS NOT NULL
      AND audited_at IS NULL
      AND (${countryArg}::text IS NULL OR COALESCE(country, 'US') = ${countryArg})
    ORDER BY opportunity_score DESC NULLS LAST, created_at ASC
    LIMIT ${limit}
  `) as unknown as Candidate[];
  console.log(JSON.stringify({ candidatos: rows.length, country: countryArg ?? "todos" }));

  let audited = 0; let phonesRecovered = 0; let cursor = 0;
  async function worker() {
    while (cursor < rows.length) {
      const lead = rows[cursor++];
      try {
        const audit = await runAudit(lead.website);
        audited += 1;
        const phone = normalizePhone(audit.publicPhone, lead.country as SupportedCountry);
        const timeZone = phone
          ? resolveLeadTimeZone(lead.country, lead.region, lead.latitude, lead.longitude, lead.city)
          : null;
        await sql`
          UPDATE leads SET
            audit_data = ${JSON.stringify(audit)}::jsonb,
            audited_at = NOW(),
            phone = COALESCE(${phone || null}, phone),
            phone_e164 = COALESCE(${phone || null}, phone_e164),
            phone_timezone = COALESCE(${timeZone}, phone_timezone),
            updated_at = NOW()
          WHERE id = ${lead.id}::bigint
        `;
        if (phone) phonesRecovered += 1;
      } catch (error) {
        console.error(JSON.stringify({ id: lead.id, error: error instanceof Error ? error.message.slice(0, 120) : String(error) }));
      }
      if (audited % 20 === 0) console.log(JSON.stringify({ auditados: audited, telefonosRecuperados: phonesRecovered }));
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  console.log(JSON.stringify({ complete: true, auditados: audited, telefonosRecuperados: phonesRecovered }));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
