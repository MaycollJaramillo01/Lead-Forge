import { randomUUID } from "node:crypto";
import { getSql } from "@/lib/db";

/** Best-effort client IP from proxy headers. */
export function clientIp(headers: Headers): string | null {
  const fwd = headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  return headers.get("x-real-ip");
}

/**
 * Atomic fixed-window rate limit backed by the `rate_limits` table.
 * Returns { allowed, count }. Fails OPEN (allowed) on DB error so a limiter
 * outage never locks legitimate users out — the budget guards remain the hard
 * cost ceiling.
 */
export async function rateLimit(
  key: string,
  max: number,
  windowSec: number,
): Promise<{ allowed: boolean; count: number }> {
  try {
    const sql = getSql();
    const rows = (await sql`
      INSERT INTO rate_limits (key, count, window_start)
      VALUES (${key}, 1, NOW())
      ON CONFLICT (key) DO UPDATE SET
        count = CASE
          WHEN rate_limits.window_start < NOW() - make_interval(secs => ${windowSec})
          THEN 1 ELSE rate_limits.count + 1 END,
        window_start = CASE
          WHEN rate_limits.window_start < NOW() - make_interval(secs => ${windowSec})
          THEN NOW() ELSE rate_limits.window_start END
      RETURNING count
    `) as Array<Record<string, unknown>>;
    const count = Number(rows[0]?.count ?? 1);
    return { allowed: count <= max, count };
  } catch (err) {
    console.error("[rate-limit] check failed", err);
    return { allowed: true, count: 0 };
  }
}

const LOGIN_MAX_FAILURES = 8;
const LOGIN_WINDOW_MINUTES = 15;
const LOGIN_RETENTION_DAYS = 90;

/** True when this email/IP has exceeded the failed-login threshold recently. */
export async function isLoginBlocked(email: string, ip: string | null): Promise<boolean> {
  try {
    const sql = getSql();
    const rows = (await sql`
      SELECT COUNT(*)::int AS n
      FROM login_requests
      WHERE status = 'fail'
        AND requested_at >= NOW() - make_interval(mins => ${LOGIN_WINDOW_MINUTES})
        AND (email = ${email} OR (${ip}::text IS NOT NULL AND ip_address = ${ip}))
    `) as Array<Record<string, unknown>>;
    return Number(rows[0]?.n ?? 0) >= LOGIN_MAX_FAILURES;
  } catch (err) {
    console.error("[rate-limit] login check failed", err);
    return false;
  }
}

/** Records a login attempt for throttling + the admin audit view. */
export async function recordLoginAttempt(
  email: string,
  ip: string | null,
  userAgent: string | null,
  status: "ok" | "fail" | "blocked",
): Promise<void> {
  try {
    const sql = getSql();
    await sql`
      WITH purge AS (
        DELETE FROM login_requests
        WHERE requested_at < NOW() - make_interval(days => ${LOGIN_RETENTION_DAYS})
      )
      INSERT INTO login_requests (id, email, requested_at, ip_address, user_agent, status)
      VALUES (${randomUUID()}, ${email}, NOW(), ${ip}, ${userAgent}, ${status})
    `;
  } catch (err) {
    console.error("[rate-limit] login log failed", err);
  }
}
