import { getSql } from "@/lib/db";
import { inngest } from "../client";

const MAX_ATTEMPTS = 5;
const STALE_AFTER_MINUTES = 20;

export interface OrphanedTask {
  id: string;
  attemptCount: number;
}

export interface ReconcileDependencies {
  findOrphans(): Promise<OrphanedTask[]>;
  abandon(task: OrphanedTask): Promise<void>;
  requeue(task: OrphanedTask): Promise<void>;
}

export async function findOrphanedTasks(): Promise<OrphanedTask[]> {
  const sql = getSql();
  const rows = await sql`
    SELECT st.id::text AS id, st.attempt_count
    FROM scrape_tasks st
    LEFT JOIN task_locks tl
      ON tl.lock_key = 'scrape:' || st.id::text AND tl.expires_at > NOW()
    WHERE st.status IN ('running', 'queued')
      AND tl.lock_key IS NULL
      AND COALESCE(st.last_enqueued_at, st.created_at) <
          NOW() - make_interval(mins => ${STALE_AFTER_MINUTES})
  `;
  return (rows as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    attemptCount: Number(row.attempt_count ?? 0),
  }));
}

export async function abandonOrphanedTask(task: OrphanedTask): Promise<void> {
  const sql = getSql();
  await sql`
    UPDATE scrape_tasks
    SET status = 'error',
        review_reason = 'reconciliation: max attempts exceeded',
        finished_at = NOW()
    WHERE id = ${task.id} AND status IN ('running', 'queued')
  `;
}

type SendScrapeEvent = (taskId: string) => Promise<void>;

export async function requeueOrphanedTask(
  task: OrphanedTask,
  send: SendScrapeEvent = async (taskId) => {
    await inngest.send({ name: "scrape/task.requested", data: { taskId } });
  },
): Promise<void> {
  const sql = getSql();
  await sql`
    DELETE FROM task_locks
    WHERE lock_key = ${`scrape:${task.id}`} AND expires_at <= NOW()
  `;
  await send(task.id);
  // attempt_count sube ACÁ y no solo en executeScrapeTask: si el evento se
  // entrega pero la función nunca corre (app sin sincronizar con Inngest, por
  // ejemplo), el contador no avanzaba y la tarea se reencolaba cada 15 minutos
  // para siempre, sin alcanzar nunca MAX_ATTEMPTS ni terminar en revisión.
  await sql`
    UPDATE scrape_tasks
    SET status = 'queued',
        review_reason = 'reconciliation: event requeued',
        finished_at = NULL,
        attempt_count = attempt_count + 1,
        last_enqueued_at = NOW()
    WHERE id = ${task.id} AND status IN ('running', 'queued')
  `;
}

const defaultDependencies: ReconcileDependencies = {
  findOrphans: findOrphanedTasks,
  abandon: abandonOrphanedTask,
  requeue: requeueOrphanedTask,
};

export async function reconcileOrphanedTasks(
  dependencies: ReconcileDependencies = defaultDependencies,
): Promise<{ checked: number; requeued: number; abandoned: number }> {
  const orphaned = await dependencies.findOrphans();
  let requeued = 0;
  let abandoned = 0;
  for (const task of orphaned) {
    if (task.attemptCount >= MAX_ATTEMPTS) {
      await dependencies.abandon(task);
      abandoned++;
    } else {
      await dependencies.requeue(task);
      requeued++;
    }
  }
  return { checked: orphaned.length, requeued, abandoned };
}

/**
 * Re-sends orphaned task events every 15 minutes. The helper above is exported
 * so the real transition can be exercised without emulating Inngest internals.
 */
export const reconcileStuckTasks = inngest.createFunction(
  { id: "reconcile-stuck-tasks", name: "Reconcile stuck scrape tasks", retries: 1 },
  { cron: "*/15 * * * *" },
  async ({ step }) => step.run("requeue-orphaned-tasks", () => reconcileOrphanedTasks()),
);
