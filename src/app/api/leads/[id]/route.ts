import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { requireApprovedSession } from "@/lib/security/session";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireApprovedSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const requestedTask = new URL(req.url).searchParams.get("task");
  const taskId = requestedTask && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestedTask)
    ? requestedTask
    : null;
  const sql = getSql();
  const rows = taskId ? await sql`
    SELECT l.*,
           tl.business_name_snapshot AS name,
           tl.phone_snapshot AS phone,
           COALESCE(tl.source_snapshot, l.source) AS source,
           tl.captured_at AS created_at
    FROM leads l
    JOIN task_leads tl ON tl.lead_id = l.id AND tl.task_id = ${taskId}
    WHERE l.id = ${id} AND LOWER(COALESCE(l.source, '')) <> 'yelp'
    LIMIT 1
  ` : await sql`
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
