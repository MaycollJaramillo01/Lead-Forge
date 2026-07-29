import "dotenv/config";
import { getSql } from "../src/lib/db";
import { resolveLeadTimeZone, toE164 } from "../src/lib/outreach/channel";

async function main() {
  const sql = getSql();
  const rows = await sql`
    SELECT id::text AS id, phone, country, region, city, latitude, longitude
    FROM leads
    WHERE NULLIF(phone, '') IS NOT NULL
      AND (
        phone_e164 IS NULL
        OR phone_timezone IS NULL
      )
    ORDER BY id
  ` as Array<Record<string, unknown>>;

  const normalized = rows.flatMap((row) => {
    const phone = toE164(
      row.phone ? String(row.phone) : null,
      row.country ? String(row.country) : null,
    );
    if (!phone) return [];
    return [{
      id: String(row.id),
      phone,
      timeZone: resolveLeadTimeZone(
        row.country ? String(row.country) : null,
        row.region ? String(row.region) : null,
        row.latitude == null ? null : Number(row.latitude),
        row.longitude == null ? null : Number(row.longitude),
        row.city ? String(row.city) : null,
      ),
    }];
  });

  let updated = 0;
  for (let index = 0; index < normalized.length; index += 1_000) {
    const chunk = normalized.slice(index, index + 1_000);
    const ids = chunk.map((row) => row.id);
    const phones = chunk.map((row) => row.phone);
    const timeZones = chunk.map((row) => row.timeZone ?? "");
    const saved = await sql`
      WITH incoming AS (
        SELECT *
        FROM UNNEST(
          ${ids}::bigint[],
          ${phones}::text[],
          ${timeZones}::text[]
        ) AS item(id, phone, time_zone)
      )
      UPDATE leads l
      SET phone_e164 = incoming.phone,
          phone_timezone = COALESCE(NULLIF(incoming.time_zone, ''), l.phone_timezone),
          updated_at = NOW()
      FROM incoming
      WHERE l.id = incoming.id
      RETURNING l.id
    `;
    updated += (saved as unknown[]).length;
  }

  console.log(JSON.stringify({
    examined: rows.length,
    normalized: normalized.length,
    invalid: rows.length - normalized.length,
    updated,
    timezoneResolved: normalized.filter((row) => row.timeZone).length,
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
