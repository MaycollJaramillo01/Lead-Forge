import { neon } from "@neondatabase/serverless";
import { getOutreachReadiness } from "@/lib/outreach/readiness";
import { requireWorkspaceSession } from "@/lib/security/session";
import { redirect } from "next/navigation";
import { DashboardView } from "./dashboard-view";

export const dynamic = "force-dynamic";

/** Meta diaria de captura que sostiene el cron de volumen. */
const DAILY_LEAD_GOAL = Math.max(1, Number(process.env.DAILY_LEAD_GOAL ?? "2000"));

export default async function DashboardPage() {
  const session = await requireWorkspaceSession();
  if (!session) redirect("/login");
  const wsId = session.user.workspaceId!;

  const db = neon(process.env.DATABASE_URL!);
  const [
    [stats],
    [delta],
    nicheRows,
    dayRows,
    taskRows,
    countryRows,
    cityRows,
    readiness,
  ] = await Promise.all([
    db`SELECT
      (SELECT COUNT(*)::int FROM leads WHERE workspace_id = ${wsId}) AS total_leads,
      (SELECT COUNT(*)::int FROM leads WHERE workspace_id = ${wsId} AND created_at > NOW() - INTERVAL '24 hours') AS today_leads,
      (SELECT COUNT(*)::int FROM scrape_tasks WHERE workspace_id = ${wsId} AND status = 'completed') AS done_tasks,
      (SELECT COUNT(*)::int FROM scrape_tasks WHERE workspace_id = ${wsId} AND status IN ('queued', 'running')) AS running_tasks,
      (SELECT COUNT(*)::int FROM scrape_tasks
        WHERE workspace_id = ${wsId} AND status = 'error' AND created_at > NOW() - INTERVAL '24 hours') AS failed_tasks,
      -- Atascada = 'running' sin avanzar más allá del lock de 15 minutos.
      (SELECT COUNT(*)::int FROM scrape_tasks
        WHERE workspace_id = ${wsId} AND status = 'running' AND created_at < NOW() - INTERVAL '30 minutes') AS stuck_tasks,
      -- Guardia contra el cero silencioso (caso Londres): mercados que alguna
      -- vez produjeron leads y cuyas tareas de las últimas 24 h dieron todas 0.
      (SELECT COUNT(DISTINCT t.location)::int FROM scrape_tasks t
        WHERE t.workspace_id = ${wsId}
          AND t.status = 'completed'
          AND t.finished_at > NOW() - INTERVAL '24 hours'
          AND COALESCE(t.leads_count, 0) = 0
          AND EXISTS (
            SELECT 1 FROM scrape_tasks h
            WHERE h.workspace_id = ${wsId} AND h.location = t.location AND h.status = 'completed'
              AND COALESCE(h.leads_count, 0) > 0)
          AND NOT EXISTS (
            SELECT 1 FROM scrape_tasks r
            WHERE r.workspace_id = ${wsId} AND r.location = t.location AND r.status = 'completed'
              AND r.finished_at > NOW() - INTERVAL '24 hours'
              AND COALESCE(r.leads_count, 0) > 0)) AS zero_markets`,
    db`SELECT
      (SELECT COUNT(*)::int FROM leads WHERE workspace_id = ${wsId} AND created_at > NOW() - INTERVAL '48 hours' AND created_at <= NOW() - INTERVAL '24 hours') AS yesterday_leads,
      (SELECT COUNT(*)::int FROM leads WHERE workspace_id = ${wsId} AND created_at <= NOW() - INTERVAL '48 hours') AS total_before`,
    db`SELECT COALESCE(t.keyword, l.source) AS niche, COUNT(l.id)::int AS count
      FROM leads l LEFT JOIN scrape_tasks t ON t.id = l.task_id
      WHERE l.workspace_id = ${wsId}
      GROUP BY COALESCE(t.keyword, l.source) ORDER BY count DESC LIMIT 6`,
    db`SELECT TO_CHAR(DATE(created_at), 'DD Mon') AS label, DATE(created_at)::text AS day, COUNT(*)::int AS count
      FROM leads WHERE workspace_id = ${wsId} AND created_at > NOW() - INTERVAL '7 days'
      GROUP BY DATE(created_at), label ORDER BY DATE(created_at)`,
    db`SELECT id::text AS id, keyword, location, status, leads_count, created_at
      FROM scrape_tasks WHERE workspace_id = ${wsId} ORDER BY created_at DESC LIMIT 6`,
    db`SELECT COALESCE(country, 'UNK')::text AS country,
      COUNT(*)::int AS total,
      COUNT(phone_e164)::int AS with_phone,
      COUNT(email)::int AS with_email,
      ROUND(AVG(opportunity_score))::int AS avg_score
      FROM leads WHERE workspace_id = ${wsId}
      GROUP BY COALESCE(country, 'UNK')
      ORDER BY total DESC`,
    db`SELECT
      city,
      country,
      ROUND(AVG(latitude)::numeric, 4) AS lat,
      ROUND(AVG(longitude)::numeric, 4) AS lon,
      COUNT(*)::int AS total,
      COUNT(phone_e164)::int AS with_phone,
      COUNT(email)::int AS with_email
      FROM leads
      WHERE workspace_id = ${wsId} AND latitude IS NOT NULL AND longitude IS NOT NULL AND city IS NOT NULL
      GROUP BY city, country
      HAVING COUNT(*) > 5
      ORDER BY total DESC
      LIMIT 200`,
    getOutreachReadiness(wsId),
  ]);

  return (
    <DashboardView
      goal={DAILY_LEAD_GOAL}
      readiness={readiness}
      totals={{
        total: Number(stats?.total_leads ?? 0),
        today: Number(stats?.today_leads ?? 0),
        completed: Number(stats?.done_tasks ?? 0),
        running: Number(stats?.running_tasks ?? 0),
        failed: Number(stats?.failed_tasks ?? 0),
        stuck: Number(stats?.stuck_tasks ?? 0),
        zeroMarkets: Number(stats?.zero_markets ?? 0),
      }}
      yesterday={Number(delta?.yesterday_leads ?? 0)}
      countries={countryRows.map((row) => ({
        country: String(row.country ?? ""),
        total: Number(row.total ?? 0),
        withPhone: Number(row.with_phone ?? 0),
        withEmail: Number(row.with_email ?? 0),
        avgScore: Number(row.avg_score ?? 0),
      }))}
      cities={cityRows.map((row) => ({
        city: String(row.city ?? ""),
        country: String(row.country ?? ""),
        lat: Number(row.lat ?? 0),
        lon: Number(row.lon ?? 0),
        total: Number(row.total ?? 0),
        withPhone: Number(row.with_phone ?? 0),
        withEmail: Number(row.with_email ?? 0),
      }))}
      niches={nicheRows.map((row) => ({ niche: String(row.niche ?? ""), count: Number(row.count ?? 0) }))}
      days={dayRows.map((row) => ({
        label: String(row.label ?? ""),
        day: String(row.day ?? ""),
        count: Number(row.count ?? 0),
      }))}
      tasks={taskRows.map((row) => ({
        id: String(row.id),
        keyword: String(row.keyword ?? ""),
        location: row.location ? String(row.location) : null,
        status: String(row.status ?? ""),
        leads: row.leads_count == null ? null : Number(row.leads_count),
        createdAt: row.created_at ? new Date(row.created_at as string).toISOString() : null,
      }))}
    />
  );
}