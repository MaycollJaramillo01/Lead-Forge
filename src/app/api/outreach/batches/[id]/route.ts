import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { getSql } from "@/lib/db";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  action: z.enum(["release", "mark_contacted"]),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: "invalid batch id" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const sql = getSql();
  const rows = parsed.data.action === "release"
    ? await sql`
        UPDATE leads
        SET outreach_status = 'not_contacted',
            outreach_channel = NULL,
            outreach_batch_id = NULL,
            outreach_reserved_at = NULL,
            updated_at = NOW()
        WHERE outreach_batch_id = ${id}
          AND outreach_status = 'reserved'
        RETURNING id
      `
    : await sql`
        UPDATE leads
        SET outreach_status = 'contacted',
            last_contacted_at = NOW(),
            updated_at = NOW()
        WHERE outreach_batch_id = ${id}
          AND outreach_status = 'reserved'
        RETURNING id
      `;

  return NextResponse.json({
    batchId: id,
    action: parsed.data.action,
    updated: (rows as unknown[]).length,
  });
}
