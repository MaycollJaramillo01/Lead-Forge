import { NextResponse } from "next/server";
import type { Session } from "next-auth";
import { z } from "zod";
import { getSql } from "@/lib/db";
import { recordSecurityEvent } from "@/lib/security/audit-log";
import { isAdminSession, requireApprovedSession } from "@/lib/security/session";

export const dynamic = "force-dynamic";

async function requireAdmin(): Promise<{ error: NextResponse } | { session: Session }> {
  const session = await requireApprovedSession();
  if (!session) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  if (!isAdminSession(session)) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { session };
}

export async function GET() {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const sql = getSql();
  const users = await sql`
    SELECT id::text AS id, email, name, role, approved, created_at
    FROM users
    ORDER BY approved ASC, created_at DESC
    LIMIT 200
  `;
  return NextResponse.json({ users }, { headers: { "Cache-Control": "no-store" } });
}

const ActionSchema = z.object({
  userId: z.string().uuid(),
  action: z.enum(["approve", "revoke", "make_admin", "make_user"]),
});

export async function POST(req: Request) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const parsed = ActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "validation" }, { status: 400 });
  const { userId, action } = parsed.data;

  // Prevent an admin from locking themselves out.
  if (userId === guard.session.user?.id && (action === "revoke" || action === "make_user")) {
    return NextResponse.json({ error: "No puedes quitarte tus propios permisos." }, { status: 400 });
  }

  const sql = getSql();
  switch (action) {
    case "approve":
      await sql`UPDATE users SET approved = true, updated_at = NOW() WHERE id = ${userId}`;
      break;
    case "revoke":
      await sql`UPDATE users SET approved = false, updated_at = NOW() WHERE id = ${userId}`;
      break;
    case "make_admin":
      await sql`UPDATE users SET role = 'admin', updated_at = NOW() WHERE id = ${userId}`;
      break;
    case "make_user":
      await sql`UPDATE users SET role = 'user', updated_at = NOW() WHERE id = ${userId}`;
      break;
  }
  await recordSecurityEvent({
    actorUserId: guard.session.user!.id!,
    action: `user.${action}`,
    targetType: "user",
    targetId: userId,
  });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
