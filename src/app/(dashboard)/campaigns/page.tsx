import Link from "next/link";
import { redirect } from "next/navigation";
import { neon } from "@neondatabase/serverless";
import { getWorkspaceId } from "@/lib/security/session";
import { rankMarketRecommendations } from "@/lib/markets/recommendations";
import { CampaignWorkspace } from "./campaign-workspace";
import { WorkflowProgress } from "@/components/workflow-progress";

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
      SELECT id, keyword, location, provider, status, leads_count, created_at, finished_at, notes, review_reason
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
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Paso 1 · Descubrir</p>
          <h1 className="page-title mt-2 max-w-3xl">Encuentra negocios con una búsqueda guiada.</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Elige país, método y ubicación. Cuando termine, abre los resultados para priorizarlos.</p>
        </div>
        <div className="badge-neutral">
          <span className="h-1.5 w-1.5 rounded-full bg-primary" /> {tasks.filter((task) => ["queued", "running"].includes(String(task.status))).length} tareas activas
        </div>
      </header>

      <WorkflowProgress current="discover" />

      <CampaignWorkspace marketRecommendations={recommendations} />

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
          <div><h2 className="section-title">Búsquedas recientes</h2><p className="mt-1 text-sm text-muted-foreground">Revisa el estado y abre los leads encontrados sin perder el contexto.</p></div>
          <span className="font-mono text-2xs uppercase tracking-[0.08em] text-muted-foreground">{tasks.length.toString().padStart(2, "0")} registros</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="table-head">
              <tr>
              <th className="px-6 py-2.5">Búsqueda</th>
              <th className="px-6 py-2.5">Ubicación</th>
              <th className="px-6 py-2.5">Fuente</th>
              <th className="px-6 py-2.5">Estado</th>
              <th className="px-6 py-2.5">Leads</th>
              <th className="px-6 py-2.5">Fecha</th>
              <th className="px-6 py-2.5"><span className="sr-only">Exportar</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {tasks.length === 0 && (
              <tr>
                <td colSpan={7} className="px-6 py-14 text-center text-muted-foreground">
                  Aún no hay búsquedas. Elige un flujo arriba para comenzar.
                </td>
              </tr>
            )}
            {tasks.map((t) => (
              <tr key={String(t.id)} className="transition-colors duration-fast hover:bg-muted/40">
                <td className="max-w-xs px-6 py-3.5 font-medium capitalize">{String(t.keyword)}</td>
                <td className="px-6 py-3.5 text-muted-foreground">
                  {t.location ? String(t.location) : "—"}
                </td>
                <td className="px-6 py-3.5 text-muted-foreground">
                  {String(t.provider)}
                </td>
                <td className="px-6 py-3.5">
                  <span className="badge-neutral" title={t.review_reason ? String(t.review_reason) : undefined}><span className={`h-1.5 w-1.5 rounded-full ${String(t.status) === "completed" ? "bg-success" : String(t.status) === "error" ? "bg-danger" : "bg-warning"}`} />{STATUS_LABEL[String(t.status)] ?? String(t.status)}</span>
                  {/* Sin el motivo a la vista, una búsqueda fallida y una plaza
                      vacía se leen igual: ambas como "no sirvió". */}
                  {t.review_reason ? (
                    <p className="mt-1 max-w-xs truncate text-xs text-danger" title={String(t.review_reason)}>
                      {String(t.review_reason)}
                    </p>
                  ) : null}
                </td>
                <td className="px-6 py-3.5 font-mono tabular-nums">
                  <Link href={`/leads?task=${t.id}`} className="font-semibold text-primary hover:underline underline-offset-2">
                    {t.leads_count != null ? String(t.leads_count) : "0"}
                  </Link>
                </td>
                <td className="px-6 py-3.5 text-muted-foreground">
                  {t.created_at
                    ? new Date(t.created_at as string).toLocaleString("es-MX", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })
                    : "—"}
                </td>
                <td className="px-6 py-3.5 text-right">
                  {Number(t.leads_count ?? 0) > 0 && (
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
