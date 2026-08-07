import { getSql } from "@/lib/db";
import { buildVolumeCombos, volumeDayNumber } from "@/lib/markets/volumeBatch";
import { enqueueScrapeTask } from "@/lib/tasks/service";
import { getDefaultWorkspaceId } from "@/lib/workspaces";

const CITIES = Math.max(1, Number(process.env.VOLUME_BATCH_CITIES ?? "10"));
const INDUSTRIES = Math.max(1, Number(process.env.VOLUME_BATCH_INDUSTRIES ?? "8"));

export interface VolumeBatchResult {
  batchKey: string;
  total: number;
  enqueued: number;
  duplicates: number;
}

/**
 * Captura diaria en volumen: encola ciudad × industria para sostener la meta
 * de 2.000 leads/día (medido: 80 combinaciones → 6.767 leads).
 *
 * NO es una función Inngest propia a propósito. El plan actual admite 5
 * funciones y la validación es todo-o-nada: una sexta rompe la sincronización
 * completa y deja de procesarse hasta el scrape normal (ver el aviso en
 * runScrapeTask.ts y tests/inngestFunctions.test.ts). Por eso corre como un
 * paso más del cron diario, en runDailyNiche.
 *
 * Solo encola; la ejecución la hace runScrapeTask con su tope de
 * concurrencia, así que encolar de golpe no satura Overpass.
 */
export async function enqueueVolumeBatch(at: Date): Promise<VolumeBatchResult> {
  const batchKey = at.toISOString().slice(0, 10);
  const combos = buildVolumeCombos({
    cities: CITIES,
    industries: INDUSTRIES,
    offset: volumeDayNumber(at),
  });
  // Misma subcuenta para el chequeo y para el encolado: ver runDailyNiche.
  const workspaceId = await getDefaultWorkspaceId();
  const sql = getSql();
  let enqueued = 0;
  let duplicates = 0;

  for (const combo of combos) {
    // Si el cron reintenta el mismo día, no volver a encolar lo ya encolado.
    // Una tarea en 'error' NO cuenta como encolada: dejarla contar hacía que un
    // fallo de entrega perdiera esa combinación por el resto del día.
    const existing = (await sql`
      SELECT id FROM scrape_tasks
      WHERE request_payload->>'volumeBatchKey' = ${batchKey}
        AND request_payload->>'city' = ${combo.city}
        AND request_payload->>'industry' = ${combo.industry}
        AND workspace_id = ${workspaceId}
        AND COALESCE(status, '') <> 'error'
      LIMIT 1
    `) as Array<Record<string, unknown>>;
    if (existing[0]) {
      duplicates += 1;
      continue;
    }
    await enqueueScrapeTask({
      provider: "overpass",
      industry: combo.industry,
      country: "US",
      city: combo.city,
      state: combo.state,
      volumeBatchKey: batchKey,
      workspaceId,
    });
    enqueued += 1;
  }

  return { batchKey, total: combos.length, enqueued, duplicates };
}
