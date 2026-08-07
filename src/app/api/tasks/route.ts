import { NextResponse } from "next/server";
import { z } from "zod";
import { getSql } from "@/lib/db";
import { requireApprovedSession } from "@/lib/security/session";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await requireApprovedSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = session.user?.workspaceId;
  if (!workspaceId) return NextResponse.json({ error: "No workspace" }, { status: 403 });
  const sql = getSql();
  const id = new URL(req.url).searchParams.get("id");

  if (id) {
    // Sin esto un id que no es UUID llega a Postgres y revienta con
    // "invalid input syntax for type uuid": 500 en vez de 400.
    if (!z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ error: "invalid task id" }, { status: 400 });
    }
    const rows = await sql`
      SELECT id, keyword, location, provider, status, leads_count,
             attempt_count, review_reason, created_at, finished_at
      FROM scrape_tasks
      WHERE id = ${id} AND workspace_id = ${workspaceId}
      LIMIT 1
    `;
    const [task] = rows as Array<Record<string, unknown>>;
    if (!task) return NextResponse.json({ error: "not found" }, { status: 404 });
    return NextResponse.json(
      { task },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  }

  const tasks = await sql`
    SELECT id, keyword, location, provider, status, leads_count,
           attempt_count, review_reason, created_at, finished_at
    FROM scrape_tasks
    WHERE workspace_id = ${workspaceId}
    ORDER BY created_at DESC
    LIMIT 50
  `;
  return NextResponse.json(
    { tasks },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
