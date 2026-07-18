import "dotenv/config";
import { getSql } from "../src/lib/db";
import { prepareLead } from "../src/lib/tasks/runner";
import type { AuditResult } from "../src/lib/audit";
import type { NormalizedLead } from "../src/lib/providers/types";

async function main() {
  const sql = getSql();
  if (process.argv.includes("--summary")) {
    const summary = await sql`
      SELECT opportunity_band, COUNT(*)::int AS count,
             ROUND(AVG(opportunity_score), 1) AS average
      FROM leads
      WHERE LOWER(COALESCE(source, '')) <> 'yelp'
      GROUP BY opportunity_band
      ORDER BY opportunity_band
    `;
    const yelpRows = await sql`
      SELECT COUNT(*)::int AS count
      FROM leads
      WHERE LOWER(COALESCE(source, '')) = 'yelp'
         OR COALESCE(source_url, '') ILIKE '%yelp.com%'
    `;
    const [yelp] = yelpRows as Array<Record<string, unknown>>;
    console.log(JSON.stringify({ summary, persistedYelpRows: Number(yelp.count) }));
    return;
  }
  const rows = await sql`
    SELECT id, source, name, category, keyword, address, street, city, region,
           postal_code, country, phone, website, email, latitude, longitude,
           source_metadata, audit_data, created_at
    FROM leads
    WHERE LOWER(COALESCE(source, '')) <> 'yelp'
    ORDER BY id
  ` as Array<Record<string, unknown>>;

  const updates: Array<Record<string, unknown>> = [];
  for (const row of rows) {
    const metadata = (row.source_metadata ?? {}) as Record<string, unknown>;
    const raw: NormalizedLead = {
      source: String(row.source ?? "unknown"),
      source_id: String(metadata.sourceId ?? row.id),
      business_name: String(row.name),
      category: String(row.category ?? ""),
      industry: String(row.keyword ?? row.category ?? ""),
      address: String(row.address ?? row.street ?? ""),
      city: String(row.city ?? ""),
      state: String(row.region ?? ""),
      zip: String(row.postal_code ?? ""),
      country: "US",
      phone: String(row.phone ?? ""),
      website: String(row.website ?? ""),
      email: String(row.email ?? ""),
      latitude: row.latitude == null ? "" : String(row.latitude),
      longitude: row.longitude == null ? "" : String(row.longitude),
      raw_tags: (metadata.rawTags ?? {}) as Record<string, unknown>,
      captured_at: row.created_at ? new Date(String(row.created_at)).toISOString() : new Date().toISOString(),
    };
    const prepared = prepareLead(raw, (row.audit_data as AuditResult | null) ?? null);
    updates.push({
      id: String(row.id),
      normalized_name: prepared.normalizedName,
      opportunity_score: prepared.score.opportunityScore,
      website_fit_score: prepared.score.websiteFitScore,
      ads_fit_score: prepared.score.adsFitScore,
      contactability_score: prepared.score.contactabilityScore,
      opportunity_band: prepared.score.priority,
      score_breakdown: prepared.score.scoreBreakdown,
    });
  }

  for (let index = 0; index < updates.length; index += 250) {
    const batch = updates.slice(index, index + 250);
    await sql`
      WITH incoming AS (
        SELECT * FROM JSONB_TO_RECORDSET(${JSON.stringify(batch)}::jsonb) AS item(
          id BIGINT,
          normalized_name TEXT,
          opportunity_score INTEGER,
          website_fit_score INTEGER,
          ads_fit_score INTEGER,
          contactability_score INTEGER,
          opportunity_band TEXT,
          score_breakdown JSONB
        )
      )
      UPDATE leads AS lead
      SET normalized_name = incoming.normalized_name,
          opportunity_score = incoming.opportunity_score,
          website_fit_score = incoming.website_fit_score,
          ads_fit_score = incoming.ads_fit_score,
          contactability_score = incoming.contactability_score,
          opportunity_band = incoming.opportunity_band,
          score_breakdown = incoming.score_breakdown,
          score_version = 2,
          updated_at = NOW()
      FROM incoming
      WHERE lead.id = incoming.id
    `;
  }
  console.log(JSON.stringify({ updated: updates.length, scoreVersion: 2 }));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
