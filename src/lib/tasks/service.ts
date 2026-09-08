import { getSql } from "@/lib/db";
import { inngest } from "@/lib/inngest/client";
import type { SupportedCountry } from "@/lib/providers/types";
import { buildDiscoveryPlan } from "@/lib/providers/routing";
import { getDefaultWorkspaceId } from "@/lib/workspaces";

export type ScrapeProvider = "overpass" | "latino_construction";

export interface ScrapeTaskPayload {
  provider: ScrapeProvider;
  industry: string;
  country?: SupportedCountry;
  city?: string;
  state?: string;
  zip?: string;
  radiusKm?: number;
  centerLat?: number;
  centerLon?: number;
  requirePhone?: boolean;
  requireLatinoAudienceSignal?: boolean;
  dailyNicheKey?: string;
  /** Fecha (YYYY-MM-DD) de la corrida de captura en volumen que la encoló. */
  volumeBatchKey?: string;
  /** Workspace al que pertenece la tarea y los leads que genere. */
  workspaceId?: string;
}

export function taskLocation(input: ScrapeTaskPayload): string {
  return [input.city, input.state, input.zip].filter(Boolean).join(", ") || (input.country ?? "US");
}

function assertBackgroundQueueConfigured(): void {
  const isDeployed = process.env.VERCEL === "1" || process.env.NODE_ENV === "production";
  if (!isDeployed) return;

  const eventKey = process.env.INNGEST_EVENT_KEY?.trim();
  const signingKey = process.env.INNGEST_SIGNING_KEY?.trim();
  if (!eventKey || !signingKey) {
    throw new Error(
      "La cola de búsquedas no está configurada. Agrega INNGEST_EVENT_KEY e INNGEST_SIGNING_KEY con valores válidos y vuelve a desplegar.",
    );
  }
}

export async function enqueueScrapeTask(input: ScrapeTaskPayload): Promise<string> {
  assertBackgroundQueueConfigured();
  const sql = getSql();
  // Los crons y scripts no traen sesión. Sin subcuenta el runner mata la tarea
  // al persistir ("no tiene subcuenta asignada") y se pierde la captura del día.
  const workspaceId = input.workspaceId ?? (await getDefaultWorkspaceId());
  const location = taskLocation(input);
  const keyword = input.dailyNicheKey
    ? `${input.industry} · nicho diario · ${input.country ?? "US"}`
    : input.provider === "latino_construction"
    ? "construction · mercado latino prioritario"
    : input.industry;
  const plan = buildDiscoveryPlan({
    industry: input.industry,
    country: input.country ?? "US",
    city: input.city,
    state: input.state,
    zip: input.zip,
    center: input.centerLat != null && input.centerLon != null
      ? { lat: input.centerLat, lon: input.centerLon }
      : undefined,
    radiusKm: input.radiusKm,
  });
  const rows = await sql`
    INSERT INTO scrape_tasks (
      keyword, location, provider, status, sources, request_payload, workspace_id
    ) VALUES (
      ${keyword}, ${location}, ${input.provider}, 'queued',
      ${plan.allSources}, ${JSON.stringify({ ...input, workspaceId })}::jsonb,
      ${workspaceId}
    )
    RETURNING id
  `;
  const [task] = rows as Array<Record<string, unknown>>;
  const taskId = String(task.id);

  try {
    await inngest.send({
      name: "scrape/task.requested",
      data: { taskId },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await sql`
      UPDATE scrape_tasks
      SET status = 'error', review_reason = ${`No se pudo encolar: ${message}`}, finished_at = NOW()
      WHERE id = ${taskId}
    `;
    throw error;
  }

  return taskId;
}
