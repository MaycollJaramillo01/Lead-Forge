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
