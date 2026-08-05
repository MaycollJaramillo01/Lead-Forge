import { NextResponse } from "next/server";
import { z } from "zod";
import { inngest } from "@/lib/inngest/client";
import { rateLimit } from "@/lib/security/rate-limit";
import { getWorkspaceId, requireApprovedSession } from "@/lib/security/session";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(200),
  workspaceOnly: z.coerce.boolean().optional(),
});

export async function POST(request: Request) {
  const session = await requireApprovedSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const workspaceId = await getWorkspaceId();

  const limited = await rateLimit(
    `email-enrichment-batch:${session.user?.id ?? "anon"}`,
    2,
    60,
  );
  if (!limited.allowed) {
    return NextResponse.json(
      { error: "Ya se inició un batch recientemente. Revisa Inngest antes de repetirlo." },
      { status: 429 },
    );
  }

  const payload = await request.json().catch(() => ({}));
  const parsed = bodySchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { limit, workspaceOnly } = parsed.data;
  const scopeWorkspaceId = workspaceOnly ? (workspaceId ?? undefined) : undefined;

  const result = await inngest.send({
    name: "email/enrichment.batch.requested",
    data: {
      limit,
      workspaceId: scopeWorkspaceId,
      requestedBy: session.user?.id,
    },
  });

  return NextResponse.json(
    {
      accepted: true,
      limit,
      scope: scopeWorkspaceId ? "single_workspace" : "all_workspaces",
      eventIds: result.ids,
      notice: scopeWorkspaceId
        ? "Batch encolado solo para esta subcuenta."
        : "Batch encolado para todas las subcuentas. Los leads no procesados por presupuesto quedan pendientes.",
    },
    {
      status: 202,
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    },
  );
}
