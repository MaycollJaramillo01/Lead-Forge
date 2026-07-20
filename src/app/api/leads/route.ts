import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getSql } from "@/lib/db";
import { leadsQuerySchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await auth();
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
  if (query.source) { conditions.push(`l.source = $${index++}`); values.push(query.source); }
  if (query.priority) { conditions.push(`l.opportunity_band = $${index++}`); values.push(query.priority); }
  if (query.minScore != null) { conditions.push(`l.opportunity_score >= $${index++}`); values.push(query.minScore); }
  if (query.service) {
    conditions.push(`l.score_breakdown->>'recommended_service' = $${index++}`);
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
  values.push(query.take, query.skip);
  const sql = getSql();
  const rows = await sql(`
    SELECT l.id, ${nameSelect} AS name, l.category, l.city, l.region, l.postal_code,
           l.website, ${phoneSelect} AS phone, l.email, ${sourceSelect} AS source, l.is_active,
           l.opportunity_score, l.website_fit_score, l.ads_fit_score,
           l.contactability_score, l.opportunity_band,
           l.score_breakdown->>'recommended_service' AS recommended_service,
           ${createdAtSelect} AS created_at
    FROM leads l ${taskJoin}
    WHERE ${conditions.join(" AND ")}
    ORDER BY l.opportunity_score DESC, l.contactability_score DESC, l.created_at DESC
    LIMIT $${index++} OFFSET $${index}
  `, values) as Array<Record<string, unknown>>;
  return NextResponse.json(
    { count: rows.length, leads: rows },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
