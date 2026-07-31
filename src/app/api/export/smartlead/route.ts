import { NextResponse } from "next/server";
import { z } from "zod";
import { inngest } from "@/lib/inngest/client";
import { rateLimit } from "@/lib/security/rate-limit";
import { recordSecurityEvent } from "@/lib/security/audit-log";
import { isAdminSession, requireApprovedSession } from "@/lib/security/session";

export const dynamic = "force-dynamic";

const requestSchema = z.object({
  campaignId: z.string().trim().min(1, "campaignId is required"),
  limit: z.coerce.number().int().min(1).max(1000).default(200),
});

export async function POST(request: Request) {
  const session = await requireApprovedSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAdminSession(session)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const limited = await rateLimit(
    `smartlead-export:${session.user?.id ?? "anon"}`,
    2,
    60,
  );
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Smartlead sync was recently queued. Please wait a moment." },
      { status: 429 },
    );
  }

  const body = await request.json().catch(() => ({}));
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const result = await inngest.send({
    name: "smartlead/sync.requested",
    data: {
      campaignId: parsed.data.campaignId,
      limit: parsed.data.limit,
      requestedBy: session.user?.id,
    },
  });
  await recordSecurityEvent({
    actorUserId: session.user!.id!,
    action: "smartlead.sync_queued",
    targetType: "smartlead_campaign",
    targetId: parsed.data.campaignId,
    metadata: { limit: parsed.data.limit, eventIds: result.ids },
  });

  return NextResponse.json(
    {
      accepted: true,
      campaignId: parsed.data.campaignId,
      limit: parsed.data.limit,
      eventIds: result.ids,
      notice: "Smartlead sync queued successfully.",
    },
    {
      status: 202,
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    },
  );
}
