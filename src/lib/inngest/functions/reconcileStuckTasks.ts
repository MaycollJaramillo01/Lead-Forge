import { getSql } from "@/lib/db";
import { inngest } from "../client";

const MAX_ATTEMPTS = 5;
const STALE_AFTER_MINUTES = 20;

/**
 * Finds tasks stuck in 'running' or 'queued' whose lock already expired (or was
 * never acquired) — the process that owned them died, or the Inngest event
 * never reached a worker. Re-sends the event so the runner's own idempotent
 * lock/dedupe logic picks it back up; abandons it after MAX_ATTEMPTS instead
 * of retrying forever.
 */
export const reconcileStuckTasks = inngest.createFunction(
  { id: "reconcile-stuck-tasks", name: "Reconcile stuck scrape tasks", retries: 1 },
  { cron: "*/15 * * * *" },
  async ({ step }) => {
    return step.run("requeue-orphaned-tasks", async () => {
      const sql = getSql();
      const orphaned = (await sql`
        SELECT st.id::text AS id, st.attempt_count
        FROM scrape_tasks st
        LEFT JOIN task_locks tl
          ON tl.lock_key = 'scrape:' || st.id::text AND tl.expires_at > NOW()
        WHERE st.status IN ('running', 'queued')
          AND tl.lock_key IS NULL
          AND st.created_at < NOW() - make_interval(mins => ${STALE_AFTER_MINUTES})
      `) as Array<{ id: string; attempt_count: number }>;

      let requeued = 0;
      let abandoned = 0;
      for (const task of orphaned) {
        if (task.attempt_count >= MAX_ATTEMPTS) {
          await sql`
            UPDATE scrape_tasks
            SET status = 'error', review_reason = 'reconciliation: max attempts exceeded', finished_at = NOW()
            WHERE id = ${task.id} AND status IN ('running', 'queued')
          `;
          abandoned++;
          continue;
        }
        await inngest.send({ name: "scrape/task.requested", data: { taskId: task.id } });
        requeued++;
      }
      return { checked: orphaned.length, requeued, abandoned };
    });
  },
);
