import { getSql } from "@/lib/db";
import {
  SMARTLEAD_AUTO_ENRICH_BATCH_SIZE,
  SMARTLEAD_AUTO_ENRICH_INTERVAL_MINUTES,
  SMARTLEAD_READY_TARGET,
} from "@/lib/smartlead-readiness";

export const SMARTLEAD_MAX_ACTIVE_RUNS = 2;
export const SMARTLEAD_MAX_QUEUED_LEADS = 400;
export const SMARTLEAD_MAX_BATCH_SIZE = 400;

const ACTIVE_STATUSES = ["queued", "enriching", "sending"] as const;
// Un lock por subcuenta: con la cola ya separada, un lock global haria que la
// reserva de capacidad de un cliente bloqueara la de otro sin motivo.
const queueLockKey = (workspaceId: string) => `smartlead-sync-capacity:${workspaceId}`;

export type SmartleadRunStatus =
  | "queued"
  | "enriching"
  | "sending"
  | "completed"
  | "partial"
  | "failed"
  | "untracked";

export interface SmartleadQueueState {
  activeRuns: number;
  queuedLeads: number;
  readyLeads: number;
  maxActiveRuns: number;
  maxQueuedLeads: number;
  availableLeads: number;
  blocked: boolean;
  reason: string | null;
}

export interface SmartleadRunRecord {
  id: string;
  campaignId: string;
  campaignName: string | null;
  requestedCount: number;
  selectedCount: number;
  enrichedCount: number;
  enrichmentFailedCount: number;
  sentCount: number;
  status: SmartleadRunStatus;
  error: string | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

export interface SmartleadDashboard {
  queue: SmartleadQueueState;
  automation: {
    enabled: boolean;
    targetReadyLeads: number;
    batchSize: number;
    intervalMinutes: number;
  };
  totals: {
    pendingLeads: number;
    enrichingNow: number;
    readyToSend: number;
    enriched24h: number;
    sent24h: number;
    failed24h: number;
    sentTotal: number;
  };
  chart: Array<{
    day: string;
    enriched: number;
    sent: number;
    failed: number;
  }>;
  runs: SmartleadRunRecord[];
  updatedAt: string;
}

export class SmartleadQueueCapacityError extends Error {
  constructor(public readonly queue: SmartleadQueueState) {
    super(queue.reason ?? "La cola de Smartlead no tiene capacidad disponible.");
    this.name = "SmartleadQueueCapacityError";
  }
}

function numberValue(value: unknown): number {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

function isoValue(value: unknown): string | null {
  if (!value) return null;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * Un run 'queued' que nadie tomó y uno 'sending' que dejó de reportar son
 * problemas distintos y no pueden compartir umbral: si Inngest nunca recoge el
 * evento (event key inválida, app sin sincronizar), el run quedaba ocupando uno
 * de los 2 cupos activos durante 4 horas y el panel solo decía "ya hay 2
 * ejecuciones activas", sin pista de la causa real.
 */
const QUEUED_PICKUP_GRACE_MINUTES = 15;
const PROGRESS_TIMEOUT_HOURS = 4;

async function expireStaleRuns(workspaceId: string) {
  const sql = getSql();
  await sql`
    UPDATE smartlead_sync_runs
    SET status = 'failed',
        error = COALESCE(
          error,
          CASE WHEN status = 'queued'
            THEN 'El procesador en segundo plano nunca tomó esta ejecución. Verificá INNGEST_EVENT_KEY y que la app esté sincronizada con Inngest.'
            ELSE 'La ejecución dejó de reportar progreso durante 4 horas.'
          END
        ),
        completed_at = COALESCE(completed_at, NOW()),
        updated_at = NOW()
    WHERE workspace_id = ${workspaceId}
      AND status = ANY(${ACTIVE_STATUSES}::text[])
      AND (
        (status = 'queued'
          AND updated_at < NOW() - make_interval(mins => ${QUEUED_PICKUP_GRACE_MINUTES}))
        OR (status <> 'queued'
          AND updated_at < NOW() - make_interval(hours => ${PROGRESS_TIMEOUT_HOURS}))
      )
  `;
}

function queueStateFromRow(row: Record<string, unknown>): SmartleadQueueState {
  const activeRuns = numberValue(row.active_runs);
  const queuedLeads = numberValue(row.queued_leads);
  const readyLeads = numberValue(row.ready_leads);
  const availableLeads = Math.max(
    0,
    Math.min(
      SMARTLEAD_MAX_QUEUED_LEADS - queuedLeads,
      readyLeads - queuedLeads,
    ),
  );
  const blockedByRuns = activeRuns >= SMARTLEAD_MAX_ACTIVE_RUNS;
  const blockedByVolume = queuedLeads >= SMARTLEAD_MAX_QUEUED_LEADS;
  const blockedByInventory = availableLeads === 0;
  const reason = blockedByRuns
    ? `Ya hay ${activeRuns} ejecuciones activas. Espera a que una termine.`
    : blockedByVolume
      ? `La cola alcanzó su capacidad de ${SMARTLEAD_MAX_QUEUED_LEADS} leads.`
      : blockedByInventory
        ? queuedLeads > 0
          ? "Todos los leads enriquecidos disponibles ya están reservados en la cola."
          : "Aún no hay leads enriquecidos listos. El abastecimiento automático sigue trabajando."
        : null;

  return {
    activeRuns,
    queuedLeads,
    readyLeads,
    maxActiveRuns: SMARTLEAD_MAX_ACTIVE_RUNS,
    maxQueuedLeads: SMARTLEAD_MAX_QUEUED_LEADS,
    availableLeads,
    blocked: blockedByRuns || blockedByVolume || blockedByInventory,
    reason,
  };
}

async function readQueueState(workspaceId: string): Promise<SmartleadQueueState> {
  const sql = getSql();
  const rows = await sql`
    SELECT
      (
        SELECT COUNT(*)::int
        FROM smartlead_sync_runs
        WHERE workspace_id = ${workspaceId}
          AND status = ANY(${ACTIVE_STATUSES}::text[])
      ) AS active_runs,
      (
        SELECT COALESCE(SUM(
          GREATEST(
            CASE
              WHEN selected_count > 0 THEN selected_count
              ELSE requested_count
            END - sent_count - enrichment_failed_count,
            0
          )
        ), 0)::int
        FROM smartlead_sync_runs
        WHERE workspace_id = ${workspaceId}
          AND status = ANY(${ACTIVE_STATUSES}::text[])
      ) AS queued_leads,
      (
        SELECT COUNT(*)::int
        FROM leads l
        WHERE l.workspace_id = ${workspaceId}
          AND COALESCE(l.synced_to_smartlead, false) = false
          AND l.enrichment_status = 'completed'
          AND l.enriched_at >= NOW() - INTERVAL '7 days'
          AND COALESCE(l.email_verification_status, 'unverified') <> 'invalid'
          AND COALESCE(
                NULLIF(TRIM(l.owner_email), ''),
                NULLIF(TRIM(l.email), '')
              ) IS NOT NULL
          AND COALESCE(l.pain_score, 0) > 0
          AND NULLIF(TRIM(l.recommended_service), '') IS NOT NULL
      ) AS ready_leads
  `;
  return queueStateFromRow((rows as Array<Record<string, unknown>>)[0] ?? {});
}

async function acquireQueueLock(workspaceId: string): Promise<string | null> {
  const sql = getSql();
  const rows = await sql`
    INSERT INTO task_locks (lock_key, locked_at, expires_at)
    VALUES (${queueLockKey(workspaceId)}, NOW(), NOW() + INTERVAL '15 seconds')
    ON CONFLICT (lock_key) DO UPDATE
    SET locked_at = EXCLUDED.locked_at,
        expires_at = EXCLUDED.expires_at
    WHERE task_locks.expires_at < NOW()
    RETURNING locked_at
  `;
  return isoValue((rows as Array<Record<string, unknown>>)[0]?.locked_at);
}

async function releaseQueueLock(workspaceId: string, lockedAt: string) {
  const sql = getSql();
  await sql`
    DELETE FROM task_locks
    WHERE lock_key = ${queueLockKey(workspaceId)}
      AND locked_at = ${lockedAt}::timestamptz
  `;
}

export async function getSmartleadQueueState(workspaceId: string): Promise<SmartleadQueueState> {
  await expireStaleRuns(workspaceId);
  return readQueueState(workspaceId);
}

export async function createSmartleadSyncRun(input: {
  campaignId: string;
  campaignName?: string | null;
  requestedBy: string;
  workspaceId: string;
  requestedCount: number;
}): Promise<{ run: SmartleadRunRecord; queue: SmartleadQueueState }> {
  await expireStaleRuns(input.workspaceId);
  const lockedAt = await acquireQueueLock(input.workspaceId);
  if (!lockedAt) {
    const queue = await readQueueState(input.workspaceId);
    throw new SmartleadQueueCapacityError({
      ...queue,
      blocked: true,
      reason: "Otra solicitud está reservando capacidad. Intenta nuevamente en unos segundos.",
    });
  }

  try {
    const queue = await readQueueState(input.workspaceId);
    const wouldOverflow = input.requestedCount > queue.availableLeads;
    if (queue.blocked || wouldOverflow) {
      throw new SmartleadQueueCapacityError({
        ...queue,
        blocked: true,
        reason: queue.reason
          ?? `Solo quedan ${queue.availableLeads} espacios disponibles en la cola.`,
      });
    }

    const sql = getSql();
    const rows = await sql`
      INSERT INTO smartlead_sync_runs (
        campaign_id,
        campaign_name,
        requested_by,
        workspace_id,
        requested_count,
        status
      )
      VALUES (
        ${input.campaignId},
        ${input.campaignName ?? null},
        ${input.requestedBy}::uuid,
        ${input.workspaceId}::uuid,
        ${input.requestedCount},
        'queued'
      )
      RETURNING id::text,
                campaign_id,
                campaign_name,
                requested_count,
                selected_count,
                enriched_count,
                enrichment_failed_count,
                sent_count,
                status,
                error,
                created_at,
                started_at,
                completed_at
    `;

    const run = mapRun((rows as Array<Record<string, unknown>>)[0] ?? {});
    const activeRuns = queue.activeRuns + 1;
    const queuedLeads = queue.queuedLeads + input.requestedCount;
    const availableLeads = Math.max(
      0,
      Math.min(
        SMARTLEAD_MAX_QUEUED_LEADS - queuedLeads,
        queue.readyLeads - queuedLeads,
      ),
    );
    const blockedByRuns = activeRuns >= SMARTLEAD_MAX_ACTIVE_RUNS;
    const blockedByVolume = queuedLeads >= SMARTLEAD_MAX_QUEUED_LEADS;
    const blockedByInventory = availableLeads === 0;
    return {
      run,
      queue: {
        ...queue,
        activeRuns,
        queuedLeads,
        availableLeads,
        blocked: blockedByRuns || blockedByVolume || blockedByInventory,
        reason: blockedByRuns
          ? `Ya hay ${activeRuns} ejecuciones activas. Espera a que una termine.`
          : blockedByVolume
            ? `La cola alcanzó su capacidad de ${SMARTLEAD_MAX_QUEUED_LEADS} leads.`
            : blockedByInventory
              ? "Todos los leads enriquecidos disponibles ya están reservados en la cola."
              : null,
      },
    };
  } finally {
    try {
      await releaseQueueLock(input.workspaceId, lockedAt);
    } catch (error) {
      console.error("[smartlead-queue] Could not release capacity lock", error);
    }
  }
}

export async function attachSmartleadEvent(runId: string, eventId: string | null) {
  const sql = getSql();
  await sql`
    UPDATE smartlead_sync_runs
    SET event_id = ${eventId}, updated_at = NOW()
    WHERE id = ${runId}::uuid
  `;
}

export async function startSmartleadRun(
  runId: string,
  selectedCount: number,
  readyCount = selectedCount,
  rejectedCount = 0,
) {
  const sql = getSql();
  await sql`
    UPDATE smartlead_sync_runs
    SET status = 'sending',
        selected_count = ${selectedCount},
        enriched_count = ${readyCount},
        enrichment_failed_count = ${rejectedCount},
        started_at = COALESCE(started_at, NOW()),
        updated_at = NOW()
    WHERE id = ${runId}::uuid
  `;
}

export async function setSmartleadEnrichmentProgress(
  runId: string,
  enrichedCount: number,
  failedCount: number,
) {
  const sql = getSql();
  await sql`
    UPDATE smartlead_sync_runs
    SET enriched_count = ${enrichedCount},
        enrichment_failed_count = ${failedCount},
        updated_at = NOW()
    WHERE id = ${runId}::uuid
  `;
}

export async function markSmartleadRunSending(runId: string) {
  const sql = getSql();
  await sql`
    UPDATE smartlead_sync_runs
    SET status = 'sending', updated_at = NOW()
    WHERE id = ${runId}::uuid
  `;
}

export async function completeSmartleadRun(input: {
  runId: string;
  sentCount: number;
  enrichmentFailedCount: number;
  syncOk: boolean;
  error?: string | null;
}) {
  const status: SmartleadRunStatus = input.syncOk
    ? input.enrichmentFailedCount > 0 ? "partial" : "completed"
    : input.sentCount > 0 ? "partial" : "failed";
  const sql = getSql();
  await sql`
    UPDATE smartlead_sync_runs
    SET status = ${status},
        sent_count = ${input.sentCount},
        error = ${input.error ?? null},
        completed_at = NOW(),
        updated_at = NOW()
    WHERE id = ${input.runId}::uuid
  `;
}

export async function failSmartleadRun(runId: string, error: string) {
  const sql = getSql();
  await sql`
    UPDATE smartlead_sync_runs
    SET status = 'failed',
        error = ${error.slice(0, 1000)},
        completed_at = NOW(),
        updated_at = NOW()
    WHERE id = ${runId}::uuid
  `;
}

function mapRun(row: Record<string, unknown>): SmartleadRunRecord {
  return {
    id: String(row.id ?? ""),
    campaignId: String(row.campaign_id ?? ""),
    campaignName: row.campaign_name ? String(row.campaign_name) : null,
    requestedCount: numberValue(row.requested_count),
    selectedCount: numberValue(row.selected_count),
    enrichedCount: numberValue(row.enriched_count),
    enrichmentFailedCount: numberValue(row.enrichment_failed_count),
    sentCount: numberValue(row.sent_count),
    status: String(row.status ?? "failed") as SmartleadRunStatus,
    error: row.error ? String(row.error) : null,
    createdAt: isoValue(row.created_at) ?? new Date().toISOString(),
    startedAt: isoValue(row.started_at),
    completedAt: isoValue(row.completed_at),
  };
}

export async function getSmartleadDashboard(workspaceId: string): Promise<SmartleadDashboard> {
  await expireStaleRuns(workspaceId);
  const sql = getSql();
  const [queue, totalsRows, chartRows, runRows] = await Promise.all([
    readQueueState(workspaceId),
    sql`
      SELECT
        COUNT(*) FILTER (
          WHERE COALESCE(l.synced_to_smartlead, false) = false
            AND NOT COALESCE((
              l.enrichment_status = 'completed'
              AND l.enriched_at >= NOW() - INTERVAL '7 days'
              AND COALESCE(l.email_verification_status, 'unverified') <> 'invalid'
              AND COALESCE(
                    NULLIF(TRIM(l.owner_email), ''),
                    NULLIF(TRIM(l.email), '')
                  ) IS NOT NULL
              AND COALESCE(l.pain_score, 0) > 0
              AND NULLIF(TRIM(l.recommended_service), '') IS NOT NULL
            ), false)
        )::int AS pending_leads,
        COUNT(*) FILTER (WHERE l.synced_to_smartlead = true)::int AS sent_total,
        COUNT(*) FILTER (
          WHERE l.enrichment_status = 'completed'
            AND l.enriched_at >= NOW() - INTERVAL '24 hours'
        )::int AS enriched_24h,
        COUNT(*) FILTER (
          WHERE l.smartlead_synced_at >= NOW() - INTERVAL '24 hours'
        )::int AS sent_24h,
        COUNT(*) FILTER (
          WHERE l.enrichment_status = 'failed'
            AND l.updated_at >= NOW() - INTERVAL '24 hours'
        )::int AS failed_24h,
        COUNT(*) FILTER (
          WHERE COALESCE(l.synced_to_smartlead, false) = false
            AND l.enrichment_status = 'processing'
        )::int AS enriching_now,
        COUNT(*) FILTER (
          WHERE COALESCE(l.synced_to_smartlead, false) = false
            AND l.enrichment_status = 'completed'
            AND l.enriched_at >= NOW() - INTERVAL '7 days'
            AND COALESCE(l.email_verification_status, 'unverified') <> 'invalid'
            AND COALESCE(
                  NULLIF(TRIM(l.owner_email), ''),
                  NULLIF(TRIM(l.email), '')
                ) IS NOT NULL
            AND COALESCE(l.pain_score, 0) > 0
            AND NULLIF(TRIM(l.recommended_service), '') IS NOT NULL
        )::int AS ready_to_send
      FROM leads l
      WHERE l.workspace_id = ${workspaceId}
    `,
    sql`
      WITH days AS (
        SELECT generate_series(
          date_trunc('day', NOW()) - INTERVAL '6 days',
          date_trunc('day', NOW()),
          INTERVAL '1 day'
        ) AS day
      ),
      enriched AS (
        SELECT date_trunc('day', enriched_at) AS day, COUNT(*)::int AS count
        FROM leads
        WHERE workspace_id = ${workspaceId}
          AND enrichment_status = 'completed'
          AND enriched_at >= date_trunc('day', NOW()) - INTERVAL '6 days'
        GROUP BY 1
      ),
      sent AS (
        SELECT date_trunc('day', smartlead_synced_at) AS day, COUNT(*)::int AS count
        FROM leads
        WHERE workspace_id = ${workspaceId}
          AND smartlead_synced_at >= date_trunc('day', NOW()) - INTERVAL '6 days'
        GROUP BY 1
      ),
      failed AS (
        SELECT date_trunc('day', updated_at) AS day, COUNT(*)::int AS count
        FROM leads
        WHERE workspace_id = ${workspaceId}
          AND enrichment_status = 'failed'
          AND updated_at >= date_trunc('day', NOW()) - INTERVAL '6 days'
        GROUP BY 1
      )
      SELECT TO_CHAR(days.day, 'YYYY-MM-DD') AS day,
             COALESCE(enriched.count, 0)::int AS enriched,
             COALESCE(sent.count, 0)::int AS sent,
             COALESCE(failed.count, 0)::int AS failed
      FROM days
      LEFT JOIN enriched ON enriched.day = days.day
      LEFT JOIN sent ON sent.day = days.day
      LEFT JOIN failed ON failed.day = days.day
      ORDER BY days.day ASC
    `,
    sql`
      SELECT id::text,
             campaign_id,
             campaign_name,
             requested_count,
             selected_count,
             enriched_count,
             enrichment_failed_count,
             sent_count,
             status,
             error,
             created_at,
             started_at,
             completed_at
      FROM smartlead_sync_runs
      WHERE workspace_id = ${workspaceId}
      ORDER BY created_at DESC
      LIMIT 12
    `,
  ]);

  const totals = (totalsRows as Array<Record<string, unknown>>)[0] ?? {};
  return {
    queue,
    automation: {
      enabled: true,
      targetReadyLeads: SMARTLEAD_READY_TARGET,
      batchSize: SMARTLEAD_AUTO_ENRICH_BATCH_SIZE,
      intervalMinutes: SMARTLEAD_AUTO_ENRICH_INTERVAL_MINUTES,
    },
    totals: {
      pendingLeads: numberValue(totals.pending_leads),
      enrichingNow: numberValue(totals.enriching_now),
      readyToSend: numberValue(totals.ready_to_send),
      enriched24h: numberValue(totals.enriched_24h),
      sent24h: numberValue(totals.sent_24h),
      failed24h: numberValue(totals.failed_24h),
      sentTotal: numberValue(totals.sent_total),
    },
    chart: (chartRows as Array<Record<string, unknown>>).map((row) => ({
      day: String(row.day),
      enriched: numberValue(row.enriched),
      sent: numberValue(row.sent),
      failed: numberValue(row.failed),
    })),
    runs: (runRows as Array<Record<string, unknown>>).map(mapRun),
    updatedAt: new Date().toISOString(),
  };
}
