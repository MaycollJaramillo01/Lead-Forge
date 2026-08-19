import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { requireApprovedSession, isAdminSession } from "@/lib/security/session";
import { reserveHotLeadsForDialer } from "@/lib/outreach/call-queue";
import { DialerNotConfigured, pushHotLeadsToDialer } from "@/lib/outreach/push-to-dialer";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

/** Tope por ejecución: el marcador acepta 500 por request. */
const MAX_BATCH = 500;

/**
 * Envía los leads más calientes de FDS.UK a la cola del marcador.
 *
 * Empuja en vez de esperar a que tiren de aquí porque la reserva ya existe y
 * caduca sola: si el envío falla a mitad, el lote se libera y los leads vuelven
 * a la cola, así que empujar no puede perder material.
 *
 * Sólo administradores. El workspace no es un parámetro — está fijado en
 * `DIALER_WORKSPACE_SLUG`, porque los otros dos workspaces son clientes que
 * pagan por estos leads y llamarlos sería competir contra ellos.
 */
export async function POST(request: NextRequest) {
  const session = await requireApprovedSession();

  if (!session || !isAdminSession(session)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const limit = Math.min(Number(body?.limit) || 50, MAX_BATCH);

  // El ensayo se queda aquí: sólo mira lo que saldría y no reserva nada, así
  // que no necesita la mecánica de envío ni sus consecuencias.
  if (body?.dryRun === true) {
    const preview = await reserveHotLeadsForDialer({ limit, dryRun: true });

    return NextResponse.json({
      dryRun: true,
      wouldSend: preview.leads.length,
      sample: preview.leads.slice(0, 3),
    });
  }

  try {
    const result = await pushHotLeadsToDialer(limit);

    // El envío informa de su propio fallo en vez de lanzarlo: los leads ya
    // volvieron a la cola y quien llamó necesita saber cuántos, no un stack.
    return NextResponse.json(result, { status: result.error ? 502 : 200 });
  } catch (error) {
    if (error instanceof DialerNotConfigured) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }

    throw error;
  }
}
