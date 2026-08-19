import { getSql } from "@/lib/db";
import {
  buildVolumeCombos,
  volumeDayNumber,
  WORKSPACE_CAPTURE_PROFILES,
  type CaptureProfile,
} from "@/lib/markets/volumeBatch";
import { enqueueScrapeTask } from "@/lib/tasks/service";
import { listWorkspaces } from "@/lib/workspaces";

const CITIES = Math.max(1, Number(process.env.VOLUME_BATCH_CITIES ?? "10"));
const INDUSTRIES = Math.max(1, Number(process.env.VOLUME_BATCH_INDUSTRIES ?? "8"));

export interface WorkspaceBatchResult {
  slug: string;
  country: string;
  total: number;
  enqueued: number;
  duplicates: number;
}

export interface VolumeBatchResult {
  batchKey: string;
  total: number;
  enqueued: number;
  duplicates: number;
  workspaces: WorkspaceBatchResult[];
  /** Subcuentas sin perfil de captura: no se les encoló nada, y se dice cuáles. */
  skipped: string[];
}

/**
 * Captura diaria en volumen: encola ciudad × industria para sostener la meta
 * de 2.000 leads/día (medido: 80 combinaciones → 6.767 leads).
 *
 * Corre para CADA subcuenta con perfil, no solo la de por defecto. La ventana
 * de dedupe es por subcuenta (ver excludeRecentlySeen), así que el mismo
 * negocio puede entrar al inventario de dos clientes sin pisarse: cada
 * workspace es un inventario independiente.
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
async function enqueueForWorkspace(
  workspaceId: string,
  slug: string,
  profile: CaptureProfile,
  batchKey: string,
  at: Date,
): Promise<WorkspaceBatchResult> {
  const combos = buildVolumeCombos({
    cities: CITIES,
    industries: INDUSTRIES,
    offset: volumeDayNumber(at),
    markets: profile.markets,
    industryList: profile.industries,
  });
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
      country: profile.country,
      city: combo.city,
      // Varias ciudades (España) no llevan provincia: un state vacío deja el
      // área sin filtro en vez de buscar un límite administrativo inexistente.
      state: combo.state || undefined,
      volumeBatchKey: batchKey,
      workspaceId,
    });
    enqueued += 1;
  }

  return { slug, country: profile.country, total: combos.length, enqueued, duplicates };
}

export async function enqueueVolumeBatch(at: Date): Promise<VolumeBatchResult> {
  const batchKey = at.toISOString().slice(0, 10);
  const workspaces = await listWorkspaces();
  const results: WorkspaceBatchResult[] = [];
  const skipped: string[] = [];

  for (const workspace of workspaces) {
    const profile = WORKSPACE_CAPTURE_PROFILES[workspace.slug];
    if (!profile) {
      skipped.push(workspace.slug);
      continue;
    }
    results.push(
      await enqueueForWorkspace(workspace.id, workspace.slug, profile, batchKey, at),
    );
  }

  return {
    batchKey,
    total: results.reduce((sum, r) => sum + r.total, 0),
    enqueued: results.reduce((sum, r) => sum + r.enqueued, 0),
    duplicates: results.reduce((sum, r) => sum + r.duplicates, 0),
    workspaces: results,
    skipped,
  };
}
