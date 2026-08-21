import { NextResponse } from "next/server";
import { z } from "zod";
import { inngest } from "@/lib/inngest/client";
import {
  attachSmartleadEvent,
  createSmartleadSyncRun,
  failSmartleadRun,
  SMARTLEAD_MAX_BATCH_SIZE,
  SmartleadQueueCapacityError,
} from "@/lib/smartlead-runs";
import {
  getSegment,
  normalizeCampaignName,
  SMARTLEAD_SEGMENT_IDS,
} from "@/lib/smartlead-segments";
import { rateLimit } from "@/lib/security/rate-limit";
import { recordSecurityEvent } from "@/lib/security/audit-log";
import { isAdminSession, requireApprovedSession } from "@/lib/security/session";

export const dynamic = "force-dynamic";

const requestSchema = z.object({
  campaignId: z.string().trim().min(1, "campaignId is required"),
  campaignName: z.string().trim().max(160).optional(),
  segmentId: z.enum(SMARTLEAD_SEGMENT_IDS),
  limit: z.coerce.number().int().min(1).max(SMARTLEAD_MAX_BATCH_SIZE).default(200),
});

export async function POST(request: Request) {
  const session = await requireApprovedSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAdminSession(session)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const workspaceId = session.user?.workspaceId;
  if (!workspaceId) return NextResponse.json({ error: "No workspace" }, { status: 403 });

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

  const segment = getSegment(parsed.data.segmentId);
  if (!segment) {
    return NextResponse.json({ error: "Unknown segmentId" }, { status: 400 });
  }

  const campaignName = parsed.data.campaignName?.trim() ?? "";
  if (
    !campaignName
    || normalizeCampaignName(campaignName) !== normalizeCampaignName(segment.expectedCampaignName)
  ) {
    return NextResponse.json(
      {
        error: `La campaña debe llamarse exactamente «${segment.expectedCampaignName}» para el segmento seleccionado.`,
        expectedCampaignName: segment.expectedCampaignName,
        segmentId: segment.id,
      },
      { status: 400 },
    );
  }

  let queuedRun: Awaited<ReturnType<typeof createSmartleadSyncRun>>;
  try {
    queuedRun = await createSmartleadSyncRun({
      campaignId: parsed.data.campaignId,
      campaignName,
      requestedBy: session.user!.id!,
      workspaceId,
      requestedCount: parsed.data.limit,
    });
  } catch (error) {
    if (error instanceof SmartleadQueueCapacityError) {
      return NextResponse.json(
        { error: error.message, queue: error.queue },
        { status: 409 },
      );
    }
    throw error;
  }

  let result: Awaited<ReturnType<typeof inngest.send>>;
  try {
    result = await inngest.send({
      name: "smartlead/sync.requested",
      data: {
        runId: queuedRun.run.id,
        campaignId: parsed.data.campaignId,
        workspaceId,
        limit: parsed.data.limit,
        segmentId: parsed.data.segmentId,
        requestedBy: session.user?.id,
      },
    });
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : "No se pudo entregar la ejecución a Inngest.";
    await failSmartleadRun(queuedRun.run.id, message).catch((trackingError) => {
      console.error("[smartlead-sync] Could not mark rejected run", trackingError);
    });
    return NextResponse.json(
      { error: "No se pudo iniciar la sincronización con Smartlead." },
      { status: 502 },
    );
  }

  const trackingResults = await Promise.allSettled([
    attachSmartleadEvent(queuedRun.run.id, result.ids[0] ?? null),
    recordSecurityEvent({
      actorUserId: session.user!.id!,
      action: "smartlead.sync_queued",
      targetType: "smartlead_campaign",
      targetId: parsed.data.campaignId,
      metadata: {
        runId: queuedRun.run.id,
        campaignName,
        segmentId: parsed.data.segmentId,
        limit: parsed.data.limit,
        eventIds: result.ids,
      },
    }),
  ]);
  trackingResults.forEach((trackingResult) => {
    if (trackingResult.status === "rejected") {
      console.error("[smartlead-sync] Could not persist queue metadata", trackingResult.reason);
    }
  });

  return NextResponse.json(
    {
      accepted: true,
      campaignId: parsed.data.campaignId,
      segmentId: parsed.data.segmentId,
      limit: parsed.data.limit,
      runId: queuedRun.run.id,
      eventIds: result.ids,
      queue: queuedRun.queue,
      notice: "Lote agregado a la cola. El panel mostrará su progreso en tiempo real.",
    },
    {
      status: 202,
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    },
  );
}
