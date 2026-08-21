import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { leadsQuerySchema } from "@/lib/validation";
import { requireApprovedSession } from "@/lib/security/session";
import { buildLeadsQueryConditions } from "@/lib/leads/query-conditions";
import { LEAD_LANGUAGE_SELECT_SQL } from "@/lib/leads/language";
import { rateLimit, clientIp, rateLimitHeaders } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await requireApprovedSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = session.user?.workspaceId;
  if (!workspaceId) return NextResponse.json({ error: "No workspace" }, { status: 403 });
  const ip = clientIp(req.headers) ?? "unknown";
  const rl = await rateLimit(`list-leads:${ip}`, 120, 60);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: rateLimitHeaders(120, rl) },
    );
  }
  const parsed = leadsQuerySchema.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const query = parsed.data;
  const qc = buildLeadsQueryConditions({ ...query, workspaceId });
  const { conditions, values: baseValues, index, taskJoin, nameSelect, phoneSelect, sourceSelect, createdAtSelect } = qc;
  const pageSize = query.pageSize ?? query.take;
  const offset = query.page ? (query.page - 1) * pageSize : query.skip;
  const filterValues = [...baseValues];
  const values = [...baseValues];
  const sortColumn = {
    pain_score: "l.pain_score",
    rating: "l.rating",
    reviews_count: "l.reviews_count",
    created_at: "l.created_at",
  }[query.sort];
  const sortDirection = query.direction === "asc" ? "ASC" : "DESC";
  let valueIndex = index;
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
           ${LEAD_LANGUAGE_SELECT_SQL} AS language,
           ${createdAtSelect} AS created_at
    FROM leads l ${taskJoin}
    WHERE ${conditions.join(" AND ")}
    ORDER BY ${sortColumn} ${sortDirection} NULLS LAST, l.id DESC
    LIMIT $${valueIndex++} OFFSET $${valueIndex}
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
