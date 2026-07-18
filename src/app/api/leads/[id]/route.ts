import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getSql } from "@/lib/db";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const sql = getSql();
  const rows = await sql`
    SELECT * FROM leads
    WHERE id = ${id} AND LOWER(COALESCE(source, '')) <> 'yelp'
    LIMIT 1
  `;
  const [lead] = rows as Array<Record<string, unknown>>;
  if (!lead) return NextResponse.json({ error: "not found" }, { status: 404 });
  const tasks = await sql`
    SELECT t.id, t.keyword, t.location, t.provider, t.created_at
    FROM task_leads tl
    JOIN scrape_tasks t ON t.id = tl.task_id
    WHERE tl.lead_id = ${id}
    ORDER BY tl.matched_at DESC
  `;
  return NextResponse.json({ lead, tasks });
}
