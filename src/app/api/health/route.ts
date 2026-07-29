import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Liveness/readiness probe. Reports DB reachability and which integrations are wired. */
export async function GET() {
  const checks: Record<string, string> = {};
  let healthy = true;

  try {
    const sql = getSql();
    await sql`SELECT 1`;
    checks.database = "ok";
  } catch {
    checks.database = "error";
    healthy = false;
  }

  checks.background_queue = process.env.INNGEST_EVENT_KEY?.trim() ? "configured" : "unconfigured";
  checks.ai = process.env.NVIDIA_API_KEY?.trim() ? "configured" : "unconfigured";

  // Catches a queue that reports "configured" but has silently stopped
  // producing leads (e.g. the deployed environment is missing the Inngest
  // keys even though local .env has them, or the cron never got synced).
  try {
    const sql = getSql();
    const rows = (await sql`
      SELECT MAX(finished_at) AS last_completed
      FROM scrape_tasks WHERE status = 'completed'
    `) as Array<{ last_completed: string | null }>;
    const last = rows[0]?.last_completed ? new Date(rows[0].last_completed) : null;
    const staleHours = last ? (Date.now() - last.getTime()) / 3_600_000 : Infinity;
    checks.pipeline_last_completed_task = last ? last.toISOString() : "never";
    checks.pipeline_freshness = staleHours <= 26 ? "ok" : "stale";
    if (checks.pipeline_freshness === "stale" && checks.background_queue === "configured") {
      healthy = false;
    }
  } catch {
    checks.pipeline_freshness = "unknown";
  }

  return NextResponse.json(
    { status: healthy ? "ok" : "degraded", checks, timestamp: new Date().toISOString() },
    { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
