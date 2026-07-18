import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getSql } from "@/lib/db";

export async function GET(req: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const sp = Object.fromEntries(new URL(req.url).searchParams.entries());
  const conditions = ["LOWER(COALESCE(l.source, '')) <> 'yelp'"];
  const values: unknown[] = [];
  let index = 1;
  if (sp.state) { conditions.push(`l.region = $${index++}`); values.push(sp.state); }
  if (sp.zip) { conditions.push(`l.postal_code = $${index++}`); values.push(sp.zip); }
  if (sp.industry) { conditions.push(`l.category ILIKE $${index++}`); values.push(`%${sp.industry}%`); }
  if (sp.source) { conditions.push(`l.source = $${index++}`); values.push(sp.source); }
  if (sp.score) { conditions.push(`l.opportunity_score >= $${index++}`); values.push(Number(sp.score)); }
  if (sp.service) {
    conditions.push(`l.score_breakdown->>'recommended_service' = $${index++}`);
    values.push(sp.service);
  }
  if (sp.task) {
    conditions.push(`EXISTS (
      SELECT 1 FROM task_leads tl
      WHERE tl.lead_id = l.id AND tl.task_id = $${index++}
    )`);
    values.push(sp.task);
  }
  const sql = getSql();
  const rows = await sql(`
    SELECT l.name, l.category, l.city, l.region, l.postal_code,
           l.phone, l.email, l.website, l.source, l.opportunity_score,
           l.website_fit_score, l.ads_fit_score, l.opportunity_band,
           l.score_breakdown->>'recommended_service' AS recommended_service,
           l.created_at
    FROM leads l
    WHERE ${conditions.join(" AND ")}
    ORDER BY l.opportunity_score DESC, l.contactability_score DESC
    LIMIT 5000
  `, values) as Array<Record<string, unknown>>;

  const esc = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const header = "Nombre,Categoría,Ciudad,Estado,ZIP,Teléfono,Email,Website,Fuente,Score,Fit web,Fit ads,Prioridad,Servicio recomendado,Fecha\n";
  const csv = rows.map((row) => [
    row.name, row.category, row.city, row.region, row.postal_code,
    row.phone, row.email, row.website, row.source, row.opportunity_score,
    row.website_fit_score, row.ads_fit_score, row.opportunity_band,
    row.recommended_service, row.created_at,
  ].map(esc).join(",")).join("\n");
  return new NextResponse(header + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="oportunidades.csv"',
      "Cache-Control": "private, no-store, max-age=0",
    },
  });
}
