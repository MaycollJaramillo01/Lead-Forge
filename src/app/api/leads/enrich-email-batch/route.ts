import { NextResponse } from "next/server";
import { z } from "zod";
import { inngest } from "@/lib/inngest/client";
import { rateLimit } from "@/lib/security/rate-limit";
import { requireApprovedSession } from "@/lib/security/session";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(200),
});

export async function POST(request: Request) {
  const session = await requireApprovedSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Sin esto el evento salía sin subcuenta y runEmailEnrichmentBatch repartía
  // el presupuesto de Hunter entre TODAS: pedir 200 desde la subcuenta activa
  // le dejaba a esa subcuenta 200/N. El lote es de quien lo pide.
  const workspaceId = session.user?.workspaceId;
  if (!workspaceId) return NextResponse.json({ error: "No workspace" }, { status: 403 });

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

  const result = await inngest.send({
    name: "email/enrichment.batch.requested",
    data: {
      limit: parsed.data.limit,
      workspaceId,
      requestedBy: session.user?.id,
    },
  });

  return NextResponse.json(
    {
      accepted: true,
      limit: parsed.data.limit,
      workspaceId,
      eventIds: result.ids,
      notice: "Batch encolado. Los leads no procesados por presupuesto quedan pendientes.",
    },
    {
      status: 202,
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    },
  );
}
