import Link from "next/link";
import { redirect } from "next/navigation";
import { neon } from "@neondatabase/serverless";
import { getWorkspaceId } from "@/lib/security/session";
import { rankMarketRecommendations } from "@/lib/markets/recommendations";
import { CampaignWorkspace } from "./campaign-workspace";

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = {
  completed: "Completado",
  running:   "Ejecutando",
  error:     "Error",
  queued:    "En cola",
};

export default async function CampaignsPage() {
  const workspaceId = await getWorkspaceId();
  if (!workspaceId) redirect("/login");
  const db = neon(process.env.DATABASE_URL!);
  const [tasks, leadMarketRows, taskMarketRows] = await Promise.all([
    db`
      SELECT id, keyword, location, provider, status, leads_count, created_at, finished_at, notes
      FROM scrape_tasks
      WHERE workspace_id = ${workspaceId}
      ORDER BY created_at DESC
      LIMIT 100
    `,
    db`
      SELECT
        TRIM(city) AS city,
        UPPER(TRIM(region)) AS state,
        COUNT(*)::int AS total_leads,
        COUNT(*) FILTER (WHERE NULLIF(TRIM(website), '') IS NULL)::int AS no_website,
        COUNT(*) FILTER (WHERE NULLIF(TRIM(phone), '') IS NOT NULL)::int AS with_phone,
        COUNT(*) FILTER (WHERE opportunity_score >= 70)::int AS qualified_leads,
        COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days')::int AS recent_leads
      FROM leads
      WHERE workspace_id = ${workspaceId}
        AND NULLIF(TRIM(city), '') IS NOT NULL
        AND NULLIF(TRIM(region), '') IS NOT NULL
      GROUP BY TRIM(city), UPPER(TRIM(region))
    `,
    db`
      SELECT
        TRIM(SPLIT_PART(location, ',', 1)) AS city,
        UPPER(TRIM(SPLIT_PART(location, ',', 2))) AS state,
        COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_searches,
        COALESCE(AVG(leads_count) FILTER (WHERE status = 'completed'), 0)::float AS average_leads
      FROM scrape_tasks
      WHERE workspace_id = ${workspaceId}
        AND location LIKE '%,%'
      GROUP BY
        TRIM(SPLIT_PART(location, ',', 1)),
        UPPER(TRIM(SPLIT_PART(location, ',', 2)))
    `,
  ]);

  const recommendations = rankMarketRecommendations(
    leadMarketRows.map((row) => ({
      city: String(row.city),
      state: String(row.state),
      totalLeads: Number(row.total_leads),
      noWebsite: Number(row.no_website),
      withPhone: Number(row.with_phone),
      qualifiedLeads: Number(row.qualified_leads),
      recentLeads: Number(row.recent_leads),
    })),
    taskMarketRows.map((row) => ({
      city: String(row.city),
      state: String(row.state),
      completedSearches: Number(row.completed_searches),
      averageLeads: Number(row.average_leads),
    })),
  );

  return (
    <div className="space-y-9">
      <header className="grid gap-5 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-primary">DESCUBRIMIENTO</p>
          <h1 className="mt-3 max-w-3xl font-display text-4xl font-semibold leading-none tracking-[-0.055em] sm:text-5xl">Encuentra el próximo mercado antes de prospectarlo.</h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground">Elige un flujo, define la ubicación y revisa el resultado desde una sola mesa de trabajo.</p>
        </div>
        <div className="flex items-center gap-3 border-l border-border pl-4 text-sm text-muted-foreground">
          <span className="h-2 w-2 rounded-full bg-primary" /> {tasks.filter((task) => ["queued", "running"].includes(String(task.status))).length} tareas activas
        </div>
      </header>

      <CampaignWorkspace marketRecommendations={recommendations} />

      <section className="overflow-hidden rounded-[1.25rem] border border-border bg-white/70">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border px-5 py-5 sm:px-6">
          <div><h2 className="font-display text-xl font-semibold tracking-[-0.025em]">Historial de búsquedas</h2><p className="mt-1 text-sm text-muted-foreground">Últimas 100 ejecuciones, con acceso directo a sus resultados.</p></div>
          <span className="font-mono text-xs text-muted-foreground">{tasks.length.toString().padStart(2, "0")} REGISTROS</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-muted/[0.45] text-left text-[11px] font-semibold tracking-[0.08em] text-muted-foreground">
              <tr>
              <th className="px-6 py-3">BÚSQUEDA</th>
              <th className="px-6 py-3">UBICACIÓN</th>
              <th className="px-6 py-3">FUENTE</th>
              <th className="px-6 py-3">ESTADO</th>
              <th className="px-6 py-3">LEADS</th>
              <th className="px-6 py-3">FECHA</th>
              <th className="px-6 py-3"><span className="sr-only">Exportar</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/80">
            {tasks.length === 0 && (
              <tr>
                <td colSpan={7} className="px-6 py-14 text-center text-muted-foreground">
                  Aún no hay búsquedas. Elige un flujo arriba para comenzar.
                </td>
              </tr>
            )}
            {tasks.map((t) => (
              <tr key={String(t.id)} className="hover:bg-muted/[0.35]">
                <td className="max-w-xs px-6 py-4 font-semibold capitalize">{String(t.keyword)}</td>
                <td className="px-6 py-4 text-muted-foreground">
                  {t.location ? String(t.location) : "—"}
                </td>
                <td className="px-6 py-4 text-muted-foreground">
                  {String(t.provider)}
                </td>
                <td className="px-6 py-4">
                  <span className="inline-flex items-center gap-1.5 rounded-[0.45rem] bg-muted px-2.5 py-1 text-xs font-semibold"><span className={`h-1.5 w-1.5 rounded-full ${String(t.status) === "completed" ? "bg-primary" : String(t.status) === "error" ? "bg-red-500" : "bg-amber-500"}`} />{STATUS_LABEL[String(t.status)] ?? String(t.status)}</span>
                </td>
                <td className="px-6 py-4 font-mono tabular-nums">
                  <Link href={`/leads?task=${t.id}`} className="font-semibold text-primary hover:underline underline-offset-2">
                    {t.leads_count != null ? String(t.leads_count) : "0"}
                  </Link>
                </td>
                <td className="px-6 py-4 text-muted-foreground">
                  {t.created_at
                    ? new Date(t.created_at as string).toLocaleString("es-MX", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })
                    : "—"}
                </td>
                <td className="px-6 py-4 text-right">
                  {t.leads_count && Number(t.leads_count) > 0 && (
                    <a
                      href={`/api/leads/export?task=${t.id}`}
                      className="text-xs font-semibold text-muted-foreground underline underline-offset-4 hover:text-foreground"
                    >
                      CSV
                    </a>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
