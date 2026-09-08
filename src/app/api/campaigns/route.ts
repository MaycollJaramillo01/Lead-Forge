import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { enqueueScrapeTask } from "@/lib/tasks/service";
import { createCampaignSchema } from "@/lib/validation";
import { rateLimit } from "@/lib/security/rate-limit";
import { requireApprovedSession } from "@/lib/security/session";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const session = await requireApprovedSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = session.user?.workspaceId;
  if (!workspaceId) return NextResponse.json({ error: "No workspace" }, { status: 403 });

  // Each search fans out to external providers; cap task creation per user.
  const rl = await rateLimit(`campaigns:${session.user?.id ?? "anon"}`, 30, 60);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Demasiadas búsquedas seguidas. Intenta en un minuto." }, { status: 429 });
  }

  const parsed = createCampaignSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const data = parsed.data;
  if (data.provider === "latino_construction" && (!data.city || !data.state)) {
    return NextResponse.json(
      { error: "city and state are required" },
      { status: 400 },
    );
  }

  try {
    const taskId = await enqueueScrapeTask({
      provider: data.provider,
      industry: data.industry,
      country: data.country,
      city: data.city,
      state: data.country === "US" ? data.state?.toUpperCase() : data.state,
      zip: data.zip,
      radiusKm: data.radiusKm,
      centerLat: data.centerLat,
      centerLon: data.centerLon,
      requirePhone: data.requirePhone,
      requireLatinoAudienceSignal: data.requireLatinoAudienceSignal,
      dailyNicheKey: data.dailyNicheKey,
      workspaceId,
    });
    return NextResponse.json(
      { taskId, status: "queued", leadsCount: 0 },
      { status: 202, headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 503 });
  }
}

export async function GET() {
  const session = await requireApprovedSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = session.user?.workspaceId;
  if (!workspaceId) return NextResponse.json({ error: "No workspace" }, { status: 403 });
  const sql = getSql();
  const tasks = await sql`
    SELECT id, keyword, location, provider, status, leads_count,
           attempt_count, review_reason, created_at, finished_at
    FROM scrape_tasks
    WHERE workspace_id = ${workspaceId}
    ORDER BY created_at DESC
    LIMIT 100
  `;
  return NextResponse.json(
    { campaigns: tasks },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
