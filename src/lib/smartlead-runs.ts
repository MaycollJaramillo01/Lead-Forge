import { getSql } from "@/lib/db";

export const SMARTLEAD_MAX_ACTIVE_RUNS = 2;
export const SMARTLEAD_MAX_QUEUED_LEADS = 400;
export const SMARTLEAD_MAX_BATCH_SIZE = 400;

const ACTIVE_STATUSES = ["queued", "enriching", "sending"] as const;
const QUEUE_LOCK_KEY = "smartlead-sync-capacity";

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

async function expireStaleRuns() {
  const sql = getSql();
  await sql`
    UPDATE smartlead_sync_runs
    SET status = 'failed',
        error = COALESCE(error, 'La ejecución dejó de reportar progreso durante 4 horas.'),
        completed_at = COALESCE(completed_at, NOW()),
        updated_at = NOW()
    WHERE status = ANY(${ACTIVE_STATUSES}::text[])
      AND updated_at < NOW() - INTERVAL '4 hours'
  `;
}

function queueStateFromRow(row: Record<string, unknown>): SmartleadQueueState {
  const activeRuns = numberValue(row.active_runs);
  const queuedLeads = numberValue(row.queued_leads);
  const availableLeads = Math.max(0, SMARTLEAD_MAX_QUEUED_LEADS - queuedLeads);
  const blockedByRuns = activeRuns >= SMARTLEAD_MAX_ACTIVE_RUNS;
  const blockedByVolume = queuedLeads >= SMARTLEAD_MAX_QUEUED_LEADS;
  const reason = blockedByRuns
    ? `Ya hay ${activeRuns} ejecuciones activas. Espera a que una termine.`
    : blockedByVolume
      ? `La cola alcanzó su capacidad de ${SMARTLEAD_MAX_QUEUED_LEADS} leads.`
      : null;

  return {
    activeRuns,
    queuedLeads,
    maxActiveRuns: SMARTLEAD_MAX_ACTIVE_RUNS,
    maxQueuedLeads: SMARTLEAD_MAX_QUEUED_LEADS,
    availableLeads,
    blocked: blockedByRuns || blockedByVolume,
    reason,
  };
}

async function readQueueState(): Promise<SmartleadQueueState> {
  const sql = getSql();
  const rows = await sql`
    SELECT COUNT(*)::int AS active_runs,
           COALESCE(SUM(
             GREATEST(
               CASE
                 WHEN selected_count > 0 THEN selected_count
                 ELSE requested_count
               END - sent_count - enrichment_failed_count,
               0
             )
           ), 0)::int AS queued_leads
    FROM smartlead_sync_runs
    WHERE status = ANY(${ACTIVE_STATUSES}::text[])
  `;
  return queueStateFromRow((rows as Array<Record<string, unknown>>)[0] ?? {});
}

async function acquireQueueLock(): Promise<string | null> {
  const sql = getSql();
  const rows = await sql`
    INSERT INTO task_locks (lock_key, locked_at, expires_at)
    VALUES (${QUEUE_LOCK_KEY}, NOW(), NOW() + INTERVAL '15 seconds')
    ON CONFLICT (lock_key) DO UPDATE
    SET locked_at = EXCLUDED.locked_at,
        expires_at = EXCLUDED.expires_at
    WHERE task_locks.expires_at < NOW()
    RETURNING locked_at
  `;
  return isoValue((rows as Array<Record<string, unknown>>)[0]?.locked_at);
}

async function releaseQueueLock(lockedAt: string) {
  const sql = getSql();
  await sql`
    DELETE FROM task_locks
    WHERE lock_key = ${QUEUE_LOCK_KEY}
      AND locked_at = ${lockedAt}::timestamptz
  `;
}

export async function getSmartleadQueueState(): Promise<SmartleadQueueState> {
  await expireStaleRuns();
  return readQueueState();
}

export async function createSmartleadSyncRun(input: {
  campaignId: string;
  campaignName?: string | null;
  requestedBy: string;
  requestedCount: number;
}): Promise<{ run: SmartleadRunRecord; queue: SmartleadQueueState }> {
  await expireStaleRuns();
  const lockedAt = await acquireQueueLock();
  if (!lockedAt) {
    const queue = await readQueueState();
    throw new SmartleadQueueCapacityError({
      ...queue,
      blocked: true,
      reason: "Otra solicitud está reservando capacidad. Intenta nuevamente en unos segundos.",
    });
  }

  try {
    const queue = await readQueueState();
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
        requested_count,
        status
      )
      VALUES (
        ${input.campaignId},
        ${input.campaignName ?? null},
        ${input.requestedBy}::uuid,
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
    return {
      run,
      queue: {
        ...queue,
        activeRuns: queue.activeRuns + 1,
        queuedLeads: queue.queuedLeads + input.requestedCount,
        availableLeads: Math.max(0, queue.availableLeads - input.requestedCount),
        blocked: queue.activeRuns + 1 >= SMARTLEAD_MAX_ACTIVE_RUNS
          || queue.queuedLeads + input.requestedCount >= SMARTLEAD_MAX_QUEUED_LEADS,
        reason: queue.activeRuns + 1 >= SMARTLEAD_MAX_ACTIVE_RUNS
          ? `Ya hay ${queue.activeRuns + 1} ejecuciones activas. Espera a que una termine.`
          : queue.queuedLeads + input.requestedCount >= SMARTLEAD_MAX_QUEUED_LEADS
            ? `La cola alcanzó su capacidad de ${SMARTLEAD_MAX_QUEUED_LEADS} leads.`
            : null,
      },
    };
  } finally {
    try {
      await releaseQueueLock(lockedAt);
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

export async function startSmartleadRun(runId: string, selectedCount: number) {
  const sql = getSql();
  await sql`
    UPDATE smartlead_sync_runs
    SET status = 'enriching',
        selected_count = ${selectedCount},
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

export async function getSmartleadDashboard(): Promise<SmartleadDashboard> {
  await expireStaleRuns();
  const sql = getSql();
  const [queue, totalsRows, chartRows, runRows] = await Promise.all([
    readQueueState(),
    sql`
      SELECT
        (
          SELECT COUNT(*)::int
          FROM leads l
          WHERE (
              COALESCE(NULLIF(TRIM(l.owner_email), ''), NULLIF(TRIM(l.email), '')) IS NOT NULL
              OR (
                NULLIF(TRIM(l.website), '') IS NOT NULL
                AND (
                  l.enrichment_status IS DISTINCT FROM 'completed'
                  OR l.enriched_at IS NULL
                  OR l.enriched_at < NOW() - INTERVAL '7 days'
                )
              )
            )
            AND (
              l.synced_to_smartlead = false
              OR l.synced_to_smartlead IS NULL
              OR COALESCE(l.pain_score, 0) = 0
              OR NULLIF(TRIM(l.recommended_service), '') IS NULL
            )
        ) AS pending_leads,
        (
          SELECT COUNT(*)::int FROM leads WHERE synced_to_smartlead = true
        ) AS sent_total,
        COALESCE(SUM(enriched_count) FILTER (
          WHERE created_at >= NOW() - INTERVAL '24 hours'
        ), 0)::int AS enriched_24h,
        COALESCE(SUM(sent_count) FILTER (
          WHERE created_at >= NOW() - INTERVAL '24 hours'
        ), 0)::int AS sent_24h,
        COALESCE(SUM(enrichment_failed_count) FILTER (
          WHERE created_at >= NOW() - INTERVAL '24 hours'
        ), 0)::int AS failed_24h,
        COALESCE(SUM(GREATEST(selected_count - enriched_count - enrichment_failed_count, 0)) FILTER (
          WHERE status = 'enriching'
        ), 0)::int AS enriching_now,
        COALESCE(SUM(GREATEST(enriched_count - sent_count, 0)) FILTER (
          WHERE status = ANY(${ACTIVE_STATUSES}::text[])
        ), 0)::int AS ready_to_send
      FROM smartlead_sync_runs
    `,
    sql`
      WITH days AS (
        SELECT generate_series(
          date_trunc('day', NOW()) - INTERVAL '6 days',
          date_trunc('day', NOW()),
          INTERVAL '1 day'
        ) AS day
      )
      SELECT TO_CHAR(days.day, 'YYYY-MM-DD') AS day,
             COALESCE(SUM(r.enriched_count), 0)::int AS enriched,
             COALESCE(SUM(r.sent_count), 0)::int AS sent,
             COALESCE(SUM(r.enrichment_failed_count), 0)::int AS failed
      FROM days
      LEFT JOIN smartlead_sync_runs r
        ON r.created_at >= days.day
       AND r.created_at < days.day + INTERVAL '1 day'
      GROUP BY days.day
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
      ORDER BY created_at DESC
      LIMIT 12
    `,
  ]);

  const totals = (totalsRows as Array<Record<string, unknown>>)[0] ?? {};
  return {
    queue,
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
