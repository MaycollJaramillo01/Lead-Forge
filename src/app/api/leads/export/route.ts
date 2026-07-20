import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getSql } from "@/lib/db";
import { leadsQuerySchema } from "@/lib/validation";

export async function GET(req: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const searchParams = new URL(req.url).searchParams;
  const raw = Object.fromEntries(searchParams);
  const repeatedPriorities = searchParams.getAll("priority");
  if (repeatedPriorities.length) raw.priority = repeatedPriorities.join(",");
  const parsed = leadsQuerySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "validation", issues: parsed.error.flatten() }, { status: 400 });
  const query = parsed.data;

  const conditions = ["LOWER(COALESCE(l.source, '')) <> 'yelp'"];
  const values: unknown[] = [];
  let index = 1;
  let taskJoin = "";
  let nameSelect = "l.name";
  let phoneSelect = "l.phone";

  if (query.state) { conditions.push(`l.region = $${index++}`); values.push(query.state); }
  if (query.zip) { conditions.push(`l.postal_code = $${index++}`); values.push(query.zip); }
  if (query.industry) { conditions.push(`l.keyword = $${index++}`); values.push(query.industry); }
  if (query.category) { conditions.push(`l.category ILIKE $${index++}`); values.push(`%${query.category}%`); }
  if (query.location) { conditions.push(`CONCAT_WS(' ', l.city, l.region, l.postal_code, l.location) ILIKE $${index++}`); values.push(`%${query.location}%`); }
  if (query.priority?.length) {
    const current = query.priority.filter((value) => ["critical", "high", "medium", "low"].includes(value));
    if (current.length) { conditions.push(`l.priority = ANY($${index++}::text[])`); values.push(current); }
  }
  if (query.minScore != null) { conditions.push(`l.opportunity_score >= $${index++}`); values.push(query.minScore); }
  if (query.minPainScore != null) { conditions.push(`l.pain_score >= $${index++}`); values.push(query.minPainScore); }
  if (query.maxPainScore != null) { conditions.push(`l.pain_score <= $${index++}`); values.push(query.maxPainScore); }
  if (query.hasWebsite != null) conditions.push(query.hasWebsite ? `NULLIF(l.website, '') IS NOT NULL` : `NULLIF(l.website, '') IS NULL`);
  if (query.hasSsl != null) { conditions.push(`l.has_ssl = $${index++}`); values.push(query.hasSsl); }
  if (query.maxPageSpeed != null) { conditions.push(`l.page_speed_score <= $${index++}`); values.push(query.maxPageSpeed); }
  if (query.service) { conditions.push(`(l.recommended_service = $${index} OR l.score_breakdown->>'recommended_service' = $${index++})`); values.push(query.service); }
  if (query.task) {
    taskJoin = `JOIN task_leads selected_tl ON selected_tl.lead_id = l.id AND selected_tl.task_id = $${index++}`;
    values.push(query.task);
    nameSelect = "selected_tl.business_name_snapshot";
    phoneSelect = "selected_tl.phone_snapshot";
  }

  const sql = getSql();
  const rows = await sql(`
    SELECT ${nameSelect} AS name, l.category, l.city, l.region, l.postal_code,
           ${phoneSelect} AS phone, l.owner_email, l.owner_name, l.website,
           l.rating, l.reviews_count, l.page_speed_score, l.has_ssl, l.tech_stack,
           l.pain_score, l.priority, l.pain_signals, l.recommended_service,
           l.enrichment_status, l.created_at
    FROM leads l ${taskJoin}
    WHERE ${conditions.join(" AND ")}
    ORDER BY l.pain_score DESC, l.created_at DESC
    LIMIT 5000
  `, values) as Array<Record<string, unknown>>;

  const safeSpreadsheetValue = (value: unknown) => {
    const text = Array.isArray(value) ? value.join(" | ") : String(value ?? "");
    return /^[=+\-@]/.test(text) ? `'${text}` : text;
  };
  const esc = (value: unknown) => `"${safeSpreadsheetValue(value).replace(/"/g, '""')}"`;
  const columns = ["Nombre", "Categoría", "Ciudad", "Estado", "ZIP", "Teléfono", "Email responsable", "Responsable", "Website", "Rating", "Reseñas", "PageSpeed", "SSL", "Tecnologías", "Pain score", "Prioridad", "Señales", "Servicio recomendado", "Estado enriquecimiento", "Fecha"];
  const csvRows = rows.map((row) => [
    row.name, row.category, row.city, row.region, row.postal_code, row.phone,
    row.owner_email, row.owner_name, row.website, row.rating, row.reviews_count,
    row.page_speed_score, row.has_ssl, row.tech_stack, row.pain_score, row.priority,
    row.pain_signals, row.recommended_service, row.enrichment_status, row.created_at,
  ].map(esc).join(","));
  const csv = `\uFEFF${columns.map(esc).join(",")}\n${csvRows.join("\n")}`;

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="leadforge-enriched-leads.csv"',
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
