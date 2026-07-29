import { createHash } from "node:crypto";
import { getSql } from "@/lib/db";

export function requestHash(parts: Record<string, unknown>): string {
  return createHash("sha256")
    .update(JSON.stringify(parts))
    .digest("hex")
    .slice(0, 32);
}

interface LogArgs {
  provider: string;
  endpoint: string;
  httpStatus?: number;
  creditsUsed?: number;
  costUsd?: number;
  requestHash?: string;
  cached?: boolean;
}

export interface BudgetReservation {
  allowed: boolean;
  cap: number | null;
  used: number;
  reservationId: string | null;
}

/** Best-effort usage log; logging never breaks a discovery job. */
export async function logUsage(args: LogArgs): Promise<void> {
  try {
    const sql = getSql();
    await sql`
      INSERT INTO api_usage_logs (
        provider, endpoint, http_status, credits_used,
        cost_usd, request_hash, cached
      ) VALUES (
        ${args.provider}, ${args.endpoint}, ${args.httpStatus ?? null},
        ${args.creditsUsed ?? 0}, ${args.costUsd ?? 0},
        ${args.requestHash ?? null}, ${args.cached ?? false}
      )
    `;
  } catch (error) {
    console.error("[usage] failed to log", args.provider, error);
  }
}

export async function withinDailyBudget(provider: string, envKey: string): Promise<boolean> {
  const cap = Number(process.env[envKey] ?? "0");
  if (!cap) return true;
  const sql = getSql();
  const rows = await sql`
    SELECT COUNT(*)::int AS used
    FROM api_usage_logs
    WHERE provider = ${provider}
      AND cached = false
      AND created_at >= DATE_TRUNC('day', NOW())
  `;
  const [row] = rows as Array<Record<string, unknown>>;
  return Number(row.used) < cap;
}

export async function withinMonthlyBudget(provider: string, envKey: string): Promise<boolean> {
  const cap = Number(process.env[envKey] ?? "0");
  if (!cap) return true;
  const sql = getSql();
  const rows = await sql`
    SELECT COUNT(*)::int AS used
    FROM api_usage_logs
    WHERE provider = ${provider}
      AND cached = false
      AND created_at >= DATE_TRUNC('month', NOW())
  `;
  const [row] = rows as Array<Record<string, unknown>>;
  return Number(row.used) < cap;
}

/**
 * Atomically reserves one monthly request slot. The advisory lock and insert
 * live in the same SQL statement/transaction, so concurrent workers cannot
 * all observe the last available slot and overshoot the configured cap.
 */
export async function reserveMonthlyBudget(
  provider: string,
  endpoint: string,
  envKey: string,
): Promise<BudgetReservation> {
  const cap = Number(process.env[envKey] ?? "0");
  if (!Number.isFinite(cap) || cap <= 0) {
    return { allowed: true, cap: null, used: 0, reservationId: null };
  }

  const sql = getSql();
  const rows = await sql`
    WITH budget_lock AS MATERIALIZED (
      SELECT pg_advisory_xact_lock(hashtext(${`${provider}:${envKey}`}))
    ),
    current_usage AS MATERIALIZED (
      SELECT COUNT(*)::int AS used
      FROM api_usage_logs, budget_lock
      WHERE provider = ${provider}
        AND cached = false
        AND created_at >= DATE_TRUNC('month', NOW())
    ),
    reservation AS (
      INSERT INTO api_usage_logs (
        provider, endpoint, http_status, credits_used, cached
      )
      SELECT ${provider}, ${endpoint}, NULL, 1, false
      FROM current_usage
      WHERE used < ${cap}
      RETURNING id
    )
    SELECT
      current_usage.used,
      (SELECT id::text FROM reservation) AS reservation_id
    FROM current_usage
  `;
  const [row] = rows as Array<Record<string, unknown>>;
  const used = Number(row?.used ?? 0);
  const reservationId = row?.reservation_id ? String(row.reservation_id) : null;
  return { allowed: Boolean(reservationId), cap, used, reservationId };
}

/** Completes or releases a reservation without creating a second usage row. */
export async function finalizeUsageReservation(
  reservationId: string,
  args: { httpStatus: number; creditsUsed?: number; release?: boolean },
): Promise<void> {
  try {
    const sql = getSql();
    await sql`
      UPDATE api_usage_logs
      SET http_status = ${args.httpStatus},
          credits_used = ${args.creditsUsed ?? (args.release ? 0 : 1)},
          cached = ${args.release ?? false}
      WHERE id = ${reservationId}
    `;
  } catch (error) {
    console.error("[usage] failed to finalize reservation", reservationId, error);
  }
}
