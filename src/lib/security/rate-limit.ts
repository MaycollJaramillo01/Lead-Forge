import { randomUUID } from "node:crypto";
import { getSql } from "@/lib/db";

export function clientIp(headers: Headers): string | null {
  const fwd = headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  return headers.get("x-real-ip");
}

export async function rateLimit(
  key: string,
  max: number,
  windowSec: number,
): Promise<{ allowed: boolean; count: number }> {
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
}

export function rateLimitHeaders(max: number, result: { count: number }): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(max),
    "X-RateLimit-Remaining": String(Math.max(0, max - result.count)),
  };
}

const LOGIN_MAX_FAILURES = 8;
const LOGIN_RETENTION_DAYS = 90;

export async function isLoginBlocked(email: string, ip: string | null): Promise<boolean> {
  const sql = getSql();
  const rows = (await sql`
    SELECT COUNT(*)::int AS n
    FROM login_requests
    WHERE status = 'fail'
      AND requested_at >= NOW() - make_interval(mins => 15)
      AND (email = ${email} OR (${ip}::text IS NOT NULL AND ip_address = ${ip}))
  `) as Array<Record<string, unknown>>;
  return Number(rows[0]?.n ?? 0) >= LOGIN_MAX_FAILURES;
}

export async function recordLoginAttempt(
  email: string,
  ip: string | null,
  userAgent: string | null,
  status: "ok" | "fail" | "blocked",
): Promise<void> {
  const sql = getSql();
  // ponytail: telemetria, nunca debe tumbar el login. Un fallo aqui antes
  // devolvia null en authorize() y bloqueaba TODAS las sesiones.
  try {
    await sql`
      WITH purge AS (
        DELETE FROM login_requests
        WHERE requested_at < NOW() - make_interval(days => ${LOGIN_RETENTION_DAYS})
      )
      INSERT INTO login_requests (id, email, requested_at, ip_address, user_agent, status)
      VALUES (${randomUUID()}, ${email}, NOW(), ${ip}, ${userAgent}, ${status})
    `;
  } catch (err) {
    console.error("[auth] no se pudo registrar el intento de login:", err);
  }
}