import { NextResponse } from "next/server";
import { z } from "zod";
import { inngest } from "@/lib/inngest/client";
import { rateLimit } from "@/lib/security/rate-limit";
import { getWorkspaceId, isAdminSession, requireApprovedSession } from "@/lib/security/session";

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
  // El lote de agencia recorre TODAS las subcuentas y gasta la cuota de Hunter
  // de cada una: es una decisión de producto, pero solo un admin puede tomarla.
  // Antes cualquier usuario aprobado lo disparaba y quemaba presupuesto de
  // clientes a los que ni siquiera pertenece. Un no-admin queda acotado a la
  // suya en vez de recibir un error.
  const agencyWide = !workspaceOnly && isAdminSession(session);
  const scopeWorkspaceId = agencyWide ? undefined : (workspaceId ?? undefined);
  if (!agencyWide && !scopeWorkspaceId) {
    return NextResponse.json({ error: "No workspace" }, { status: 403 });
  }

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
