import { getSql } from "@/lib/db";

export async function recordSecurityEvent(args: {
  actorUserId: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const sql = getSql();
  await sql`
    WITH purge AS (
      DELETE FROM security_audit_logs
      WHERE created_at < NOW() - INTERVAL '365 days'
    )
    INSERT INTO security_audit_logs (
      actor_user_id, action, target_type, target_id, metadata
    ) VALUES (
      ${args.actorUserId},
      ${args.action},
      ${args.targetType},
      ${args.targetId ?? null},
      ${JSON.stringify(args.metadata ?? {})}::jsonb
    )
  `;
}
