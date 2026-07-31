import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { leadsQuerySchema } from "@/lib/validation";
import { requireApprovedSession } from "@/lib/security/session";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await requireApprovedSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = leadsQuerySchema.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const query = parsed.data;
  const conditions = ["LOWER(COALESCE(l.source, '')) <> 'yelp'"];
  const values: unknown[] = [];
  let index = 1;
  let taskJoin = "";
  let nameSelect = "l.name";
  let phoneSelect = "l.phone";
  let sourceSelect = "l.source";
  let createdAtSelect = "l.created_at";
  if (query.state) { conditions.push(`l.region = $${index++}`); values.push(query.state); }
  if (query.zip) { conditions.push(`l.postal_code = $${index++}`); values.push(query.zip); }
  if (query.industry) { conditions.push(`l.keyword = $${index++}`); values.push(query.industry); }
  if (query.category) { conditions.push(`l.category ILIKE $${index++}`); values.push(`%${query.category}%`); }
  if (query.location) {
    conditions.push(`CONCAT_WS(' ', l.city, l.region, l.postal_code, l.location) ILIKE $${index++}`);
    values.push(`%${query.location}%`);
  }
  if (query.source) { conditions.push(`l.source = $${index++}`); values.push(query.source); }
  if (query.priority?.length) {
    const enrichmentPriorities = query.priority.filter((value) => ["critical", "high", "medium", "low"].includes(value));
    const legacyPriorities = query.priority.filter((value) => ["hot", "warm", "cold"].includes(value));
    const priorityParts: string[] = [];
    if (enrichmentPriorities.length) { priorityParts.push(`l.priority = ANY($${index++}::text[])`); values.push(enrichmentPriorities); }
    if (legacyPriorities.length) { priorityParts.push(`l.opportunity_band = ANY($${index++}::text[])`); values.push(legacyPriorities); }
    conditions.push(`(${priorityParts.join(" OR ")})`);
  }
  if (query.minScore != null) { conditions.push(`l.opportunity_score >= $${index++}`); values.push(query.minScore); }
  if (query.minPainScore != null) { conditions.push(`l.pain_score >= $${index++}`); values.push(query.minPainScore); }
  if (query.maxPainScore != null) { conditions.push(`l.pain_score <= $${index++}`); values.push(query.maxPainScore); }
  if (query.hasWebsite != null) conditions.push(query.hasWebsite ? `NULLIF(l.website, '') IS NOT NULL` : `NULLIF(l.website, '') IS NULL`);
  if (query.hasSsl != null) { conditions.push(`l.has_ssl = $${index++}`); values.push(query.hasSsl); }
  if (query.maxPageSpeed != null) { conditions.push(`l.page_speed_score <= $${index++}`); values.push(query.maxPageSpeed); }
  if (query.enrichmentStatus) { conditions.push(`l.enrichment_status = $${index++}`); values.push(query.enrichmentStatus); }
  if (query.emailVerificationStatus) {
    conditions.push(`l.email_verification_status = $${index++}`);
    values.push(query.emailVerificationStatus);
  }
  if (query.dncStatus) {
    conditions.push(`l.dnc_status = $${index++}`);
    values.push(query.dncStatus);
  }
  if (query.outreachStatus) {
    conditions.push(`l.outreach_status = $${index++}`);
    values.push(query.outreachStatus);
  }
  const emailReady = `(NULLIF(COALESCE(l.owner_email, l.email), '') IS NOT NULL AND l.email_verification_status = 'verified')`;
  const callContactable = `(l.phone_e164 ~ '^\\+[1-9][0-9]{7,14}$')`;
  if (query.channel === "email") conditions.push(`(${emailReady} AND NOT ${callContactable})`);
  if (query.channel === "call") conditions.push(`(${callContactable} AND NOT ${emailReady})`);
  if (query.channel === "both") conditions.push(`(${emailReady} AND ${callContactable})`);
  if (query.channel === "none") conditions.push(`(NOT ${emailReady} AND NOT ${callContactable})`);
  if (query.service) {
    conditions.push(`(l.recommended_service = $${index} OR l.score_breakdown->>'recommended_service' = $${index++})`);
    values.push(query.service);
  }
  if (query.task) {
    taskJoin = `JOIN task_leads selected_tl
      ON selected_tl.lead_id = l.id AND selected_tl.task_id = $${index++}`;
    values.push(query.task);
    nameSelect = "selected_tl.business_name_snapshot";
    phoneSelect = "selected_tl.phone_snapshot";
    sourceSelect = "COALESCE(selected_tl.source_snapshot, l.source)";
    createdAtSelect = "selected_tl.captured_at";
  }
  const pageSize = query.pageSize ?? query.take;
  const offset = query.page ? (query.page - 1) * pageSize : query.skip;
  const filterValues = [...values];
  const sortColumn = {
    pain_score: "l.pain_score",
    rating: "l.rating",
    reviews_count: "l.reviews_count",
    created_at: "l.created_at",
  }[query.sort];
  const sortDirection = query.direction === "asc" ? "ASC" : "DESC";
  values.push(pageSize, offset);
  const sql = getSql();
  const [rows, countRows] = await Promise.all([
    sql(`
    SELECT l.id, ${nameSelect} AS name, l.category, l.city, l.region, l.postal_code,
           l.website, ${phoneSelect} AS phone, l.email, ${sourceSelect} AS source, l.is_active,
           l.opportunity_score, l.website_fit_score, l.ads_fit_score,
           l.contactability_score, l.opportunity_band,
           l.rating, l.reviews_count, l.owner_email, l.owner_name, l.owner_position,
           l.email_confidence, l.email_verification_status, l.email_verification_source,
           l.email_enrichment_status, l.phone_e164, l.phone_timezone,
           l.dnc_status, l.dnc_checked_at, l.dnc_source,
           l.page_speed_score, l.page_speed_issues, l.has_ssl, l.tech_stack, l.has_cms,
           l.social_profiles, l.pain_score, l.pain_signals, l.recommended_service,
           l.priority, l.enriched_at, l.enrichment_status,
           l.outreach_status, l.outreach_channel, l.outreach_batch_id,
           ${createdAtSelect} AS created_at
    FROM leads l ${taskJoin}
    WHERE ${conditions.join(" AND ")}
    ORDER BY ${sortColumn} ${sortDirection} NULLS LAST, l.id DESC
    LIMIT $${index++} OFFSET $${index}
  `, values),
    sql(`
      SELECT COUNT(*)::int AS total
      FROM leads l ${taskJoin}
      WHERE ${conditions.join(" AND ")}
    `, filterValues),
  ]);
  const typedRows = rows as Array<Record<string, unknown>>;
  const total = Number((countRows as Array<Record<string, unknown>>)[0]?.total ?? 0);
  return NextResponse.json(
    {
      count: typedRows.length,
      total,
      page: Math.floor(offset / pageSize) + 1,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      leads: typedRows,
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
