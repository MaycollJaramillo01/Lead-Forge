import { NextResponse } from "next/server";
import { z } from "zod";
import { getSql } from "@/lib/db";
import { toE164 } from "@/lib/outreach/channel";
import { recordSecurityEvent } from "@/lib/security/audit-log";
import { isAdminSession, requireApprovedSession } from "@/lib/security/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

const resultSchema = z.object({
  phone: z.string().min(7).max(40),
  status: z.enum(["clear", "matched", "error"]),
});

const bodySchema = z.object({
  source: z.string().min(2).max(120),
  checkedAt: z.coerce.date().optional(),
  results: z.array(resultSchema).min(1).max(5_000),
});

export async function POST(request: Request) {
  const session = await requireApprovedSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAdminSession(session)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const workspaceId = session.user?.workspaceId;
  if (!workspaceId) return NextResponse.json({ error: "No workspace" }, { status: 403 });

  const payload = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const sql = getSql();
  const checkedAt = parsed.data.checkedAt ?? new Date();
  let updated = 0;
  let suppressed = 0;
  let invalid = 0;

  const normalized = parsed.data.results.flatMap((result) => {
    const phone = toE164(result.phone);
    if (!phone) {
      invalid++;
      return [];
    }
    return [{ phone, status: result.status }];
  });

  for (let index = 0; index < normalized.length; index += 500) {
    const chunk = normalized.slice(index, index + 500);
    const phones = chunk.map((result) => result.phone);
    const statuses = chunk.map((result) => result.status);
    const rows = await sql`
      WITH incoming AS (
        SELECT *
        FROM UNNEST(${phones}::text[], ${statuses}::text[])
          AS item(phone, status)
      )
      UPDATE leads l
      SET phone_e164 = incoming.phone,
          dnc_status = incoming.status,
          dnc_checked_at = ${checkedAt},
          dnc_source = ${parsed.data.source},
          outreach_status = CASE
            WHEN incoming.status = 'matched' THEN 'do_not_contact'
            ELSE l.outreach_status
          END,
          updated_at = NOW()
      FROM incoming
      WHERE COALESCE(NULLIF(l.phone_e164, ''), NULLIF(l.phone, '')) = incoming.phone
        AND l.workspace_id = ${workspaceId}
      RETURNING l.id
    `;
    updated += (rows as unknown[]).length;

    const matched = chunk.filter((result) => result.status === "matched").map((result) => result.phone);
    if (matched.length) {
      await sql`
        INSERT INTO contact_suppressions (
          contact_type, contact_value, reason, source
        )
        SELECT 'phone', phone, 'national_dnc_match', ${parsed.data.source}
        FROM UNNEST(${matched}::text[]) AS item(phone)
        ON CONFLICT (contact_type, contact_value) DO UPDATE
        SET reason = EXCLUDED.reason, source = EXCLUDED.source
      `;
      suppressed += matched.length;
    }
  }
  await recordSecurityEvent({
    actorUserId: session.user!.id!,
    action: "dnc.results_imported",
    targetType: "dnc_batch",
    metadata: {
      received: parsed.data.results.length,
      updated,
      suppressed,
      invalid,
      source: parsed.data.source,
      checkedAt: checkedAt.toISOString(),
    },
  });

  return NextResponse.json(
    {
      received: parsed.data.results.length,
      updated,
      suppressed,
      invalid,
      source: parsed.data.source,
      checkedAt: checkedAt.toISOString(),
    },
    { headers: { "Cache-Control": "private, no-store, max-age=0" } },
  );
}
