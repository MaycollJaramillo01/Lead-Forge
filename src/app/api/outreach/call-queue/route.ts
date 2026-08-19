import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { requireApprovedSession, isAdminSession } from "@/lib/security/session";
import {
  markBatchAccepted,
  releaseBatch,
  reserveHotLeadsForDialer,
} from "@/lib/outreach/call-queue";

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

  const endpoint = process.env.CALLTRACKER_INGEST_URL;
  const apiKey = process.env.CALLTRACKER_API_KEY;
  const campaignId = process.env.CALLTRACKER_CAMPAIGN_ID;

  if (!endpoint || !apiKey || !campaignId) {
    return NextResponse.json(
      {
        error:
          "Falta configuración: CALLTRACKER_INGEST_URL, CALLTRACKER_API_KEY o CALLTRACKER_CAMPAIGN_ID",
      },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const limit = Math.min(Number(body?.limit) || 50, MAX_BATCH);
  const dryRun = body?.dryRun === true;

  const reserved = await reserveHotLeadsForDialer({ limit, dryRun });

  if (reserved.leads.length === 0) {
    return NextResponse.json({
      batchId: reserved.batchId,
      reserved: 0,
      message: "No hay leads calientes disponibles",
    });
  }

  if (dryRun) {
    return NextResponse.json({
      dryRun: true,
      wouldSend: reserved.leads.length,
      sample: reserved.leads.slice(0, 3),
    });
  }

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ campaignId, leads: reserved.leads }),
      signal: AbortSignal.timeout(60_000),
    });

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      // Devolver el lote a la cola de inmediato en vez de esperar las 48 h:
      // un rechazo del marcador no debe congelar leads calientes dos días.
      const released = await releaseBatch(reserved.batchId);

      return NextResponse.json(
        {
          error: "El marcador rechazó el lote",
          status: response.status,
          detail: payload?.error?.message ?? null,
          released,
        },
        { status: 502 }
      );
    }

    // Marcados sólo después de que el marcador confirme: si se marcaran antes,
    // un fallo dejaría leads como contactados sin que nadie los haya llamado.
    const marked = await markBatchAccepted(reserved.batchId);

    return NextResponse.json({
      batchId: reserved.batchId,
      sent: reserved.leads.length,
      marked,
      dialer: payload?.data ?? null,
    });
  } catch (error) {
    const released = await releaseBatch(reserved.batchId);

    return NextResponse.json(
      {
        error: "No se pudo contactar al marcador",
        detail: error instanceof Error ? error.message : String(error),
        released,
      },
      { status: 502 }
    );
  }
}
