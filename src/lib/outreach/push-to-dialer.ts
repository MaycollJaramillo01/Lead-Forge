import { markBatchAccepted, releaseBatch, reserveHotLeadsForDialer } from "./call-queue";

/**
 * Envía los leads más calientes al marcador.
 *
 * Vive aquí y no dentro de la ruta porque tiene dos disparadores: el cron
 * diario, que es el que de verdad importa, y el botón manual del panel. Una
 * copia en cada sitio acabaría divergiendo, y la que se quedara atrás sería la
 * automática — la que nadie mira hasta que el agente se queda sin cola.
 */

export interface PushResult {
  batchId: string;
  reserved: number;
  sent: number;
  marked: number;
  released?: number;
  error?: string;
  dialer?: unknown;
}

export class DialerNotConfigured extends Error {}

export async function pushHotLeadsToDialer(limit: number): Promise<PushResult> {
  const endpoint = process.env.CALLTRACKER_INGEST_URL;
  const apiKey = process.env.CALLTRACKER_API_KEY;
  const campaignId = process.env.CALLTRACKER_CAMPAIGN_ID;

  if (!endpoint || !apiKey || !campaignId) {
    throw new DialerNotConfigured(
      "Faltan CALLTRACKER_INGEST_URL, CALLTRACKER_API_KEY o CALLTRACKER_CAMPAIGN_ID",
    );
  }

  const reserved = await reserveHotLeadsForDialer({ limit });

  if (reserved.leads.length === 0) {
    return { batchId: reserved.batchId, reserved: 0, sent: 0, marked: 0 };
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
      // Devolver el lote a la cola en el acto en vez de esperar las 48 h de la
      // reserva: un rechazo del marcador no debe congelar leads calientes dos
      // días, sobre todo si lo que falló fue algo que se arregla en minutos.
      const released = await releaseBatch(reserved.batchId);

      return {
        batchId: reserved.batchId,
        reserved: reserved.leads.length,
        sent: 0,
        marked: 0,
        released,
        error: `El marcador respondió ${response.status}: ${payload?.error?.message ?? "sin detalle"}`,
      };
    }

    // Marcados sólo después de que el marcador confirme. Al revés, un fallo
    // dejaría leads como contactados sin que nadie los haya llamado nunca.
    const marked = await markBatchAccepted(reserved.batchId);

    return {
      batchId: reserved.batchId,
      reserved: reserved.leads.length,
      sent: reserved.leads.length,
      marked,
      dialer: payload?.data ?? null,
    };
  } catch (error) {
    const released = await releaseBatch(reserved.batchId);

    return {
      batchId: reserved.batchId,
      reserved: reserved.leads.length,
      sent: 0,
      marked: 0,
      released,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
