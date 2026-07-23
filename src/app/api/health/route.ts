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

  return NextResponse.json(
    { status: healthy ? "ok" : "degraded", checks, timestamp: new Date().toISOString() },
    { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
