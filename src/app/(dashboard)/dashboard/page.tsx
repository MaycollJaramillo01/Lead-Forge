import Link from "next/link";
import { neon } from "@neondatabase/serverless";
import { AlertTriangle, ArrowRight, Clock3, Layers3, Mail, Phone, Plus, UsersRound, Zap } from "lucide-react";
import { getOutreachReadiness } from "@/lib/outreach/readiness";

export const dynamic = "force-dynamic";

/** Meta diaria de captura que sostiene el cron de volumen. */
const DAILY_LEAD_GOAL = Math.max(1, Number(process.env.DAILY_LEAD_GOAL ?? "2000"));

const STATUS: Record<string, { label: string; className: string }> = {
  completed: { label: "Completado", className: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  running: { label: "Ejecutando", className: "bg-amber-50 text-amber-800 ring-amber-600/20" },
  error: { label: "Error", className: "bg-red-50 text-red-700 ring-red-600/20" },
  queued: { label: "En cola", className: "bg-amber-50 text-amber-700 ring-amber-600/20" },
};

export default async function DashboardPage() {
  const db = neon(process.env.DATABASE_URL!);
  const [[stats], nicheRows, dayRows, recentTasks, readiness] = await Promise.all([
    db`SELECT
      (SELECT COUNT(*)::int FROM leads) AS total_leads,
      (SELECT COUNT(*)::int FROM leads WHERE created_at > NOW() - INTERVAL '24 hours') AS today_leads,
      (SELECT COUNT(*)::int FROM scrape_tasks WHERE status = 'completed') AS done_tasks,
      (SELECT COUNT(*)::int FROM scrape_tasks WHERE status IN ('queued', 'running')) AS running_tasks,
      (SELECT COUNT(*)::int FROM scrape_tasks
        WHERE status = 'error' AND created_at > NOW() - INTERVAL '24 hours') AS failed_tasks,
      -- Atascada = 'running' sin avanzar más allá del lock de 15 minutos.
      (SELECT COUNT(*)::int FROM scrape_tasks
        WHERE status = 'running' AND created_at < NOW() - INTERVAL '30 minutes') AS stuck_tasks`,
    db`SELECT COALESCE(t.keyword, l.source) AS niche, COUNT(l.id)::int AS count
      FROM leads l LEFT JOIN scrape_tasks t ON t.id = l.task_id
      GROUP BY COALESCE(t.keyword, l.source) ORDER BY count DESC LIMIT 6`,
    db`SELECT TO_CHAR(DATE(created_at), 'DD Mon') AS label, DATE(created_at) AS day, COUNT(*)::int AS count
      FROM leads WHERE created_at > NOW() - INTERVAL '7 days'
      GROUP BY DATE(created_at), label ORDER BY DATE(created_at)`,
    db`SELECT id, keyword, location, status, leads_count, created_at
      FROM scrape_tasks ORDER BY created_at DESC LIMIT 7`,
    getOutreachReadiness(),
  ]);

  const maxNiche = Math.max(1, ...nicheRows.map((row) => Number(row.count)));
  const maxDay = Math.max(1, ...dayRows.map((row) => Number(row.count)));
  const values = {
    total: Number(stats?.total_leads ?? 0),
    today: Number(stats?.today_leads ?? 0),
    completed: Number(stats?.done_tasks ?? 0),
    running: Number(stats?.running_tasks ?? 0),
    failed: Number(stats?.failed_tasks ?? 0),
    stuck: Number(stats?.stuck_tasks ?? 0),
  };
  const goalPercent = Math.min(100, Math.round((values.today / DAILY_LEAD_GOAL) * 100));

  return (
    <div className="space-y-9">
      <header className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-primary">CENTRO DE OPERACIONES</p>
          <h1 className="mt-3 max-w-3xl font-display text-4xl font-semibold leading-none tracking-[-0.055em] sm:text-5xl">Lo importante, sin ruido.</h1>
          <p className="mt-4 max-w-xl text-sm leading-6 text-muted-foreground">Rendimiento de búsquedas, crecimiento de la base y actividad reciente.</p>
        </div>
        <Link href="/campaigns" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[0.75rem] bg-foreground px-5 text-sm font-semibold text-white hover:-translate-y-0.5 hover:bg-primary active:translate-y-0">
          <Plus className="h-4 w-4" strokeWidth={1.8} /> Nueva búsqueda
        </Link>
      </header>

      {values.stuck > 0 || values.failed > 0 ? (
        <section className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-[0.9rem] border border-amber-300/70 bg-amber-50 px-5 py-4">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700" strokeWidth={1.8} />
          <p className="text-sm text-amber-900">
            {values.stuck > 0 ? <><strong className="font-semibold">{values.stuck}</strong> {values.stuck === 1 ? "tarea atascada" : "tareas atascadas"} en ejecución. </> : null}
            {values.failed > 0 ? <><strong className="font-semibold">{values.failed}</strong> con error en 24 h. </> : null}
            El reconciliador las reencola automáticamente; si persisten, revisá que la cola en segundo plano esté activa.
          </p>
        </section>
      ) : null}

      <section aria-label="Indicadores principales" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={UsersRound} label="Total de leads" value={values.total} featured />
        <Stat
          icon={Zap}
          label="Capturados hoy"
          value={values.today}
          footer={
            <div className="mt-3">
              <div className="flex items-baseline justify-between text-xs text-muted-foreground">
                <span>Meta diaria</span>
                <span className="font-mono tabular-nums">{goalPercent}% de {DAILY_LEAD_GOAL.toLocaleString("es-MX")}</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className={`h-full rounded-full ${goalPercent >= 100 ? "bg-emerald-600" : "bg-primary"}`} style={{ width: `${Math.max(2, goalPercent)}%` }} />
              </div>
            </div>
          }
        />
        <Stat
          icon={Phone}
          label="Listos para llamadas"
          value={readiness.call.ready}
          footer={<BlockerNote ready={readiness.call.ready} top={readiness.call.blockers[0]} />}
        />
        <Stat
          icon={Mail}
          label="Listos para cold email"
          value={readiness.email.ready}
          footer={<BlockerNote ready={readiness.email.ready} top={readiness.email.blockers[0]} />}
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.14fr_0.86fr]">
        <div className="rounded-[1.25rem] border border-border bg-white/[0.72] p-5 sm:p-6">
          <div className="mb-7 flex items-start justify-between gap-4">
            <div><h2 className="font-display text-xl font-semibold tracking-[-0.025em]">Leads por nicho</h2><p className="mt-1 text-sm text-muted-foreground">Dónde se concentra la oportunidad</p></div>
            <Layers3 className="h-5 w-5 text-primary" strokeWidth={1.7} />
          </div>
          {nicheRows.length === 0 ? <EmptyState message="Aún no hay datos por nicho." /> : (
            <div className="space-y-5">
              {nicheRows.map((row) => {
                const percent = Math.round((Number(row.count) / maxNiche) * 100);
                return (
                  <div key={String(row.niche)}>
                    <div className="mb-2 flex items-center justify-between gap-4 text-sm">
                      <span className="truncate font-medium capitalize">{String(row.niche)}</span>
                      <span className="font-mono tabular-nums text-muted-foreground">{Number(row.count).toLocaleString("es-MX")}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} /></div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-[1.25rem] border border-border bg-[#17231c] p-5 text-white sm:p-6">
          <div className="mb-8"><h2 className="font-display text-xl font-semibold tracking-[-0.025em]">Actividad semanal</h2><p className="mt-1 text-sm text-white/[0.45]">Leads añadidos durante los últimos 7 días</p></div>
          {dayRows.length === 0 ? <EmptyState message="Sin actividad reciente." /> : (
            <div className="flex h-48 items-end gap-3 border-b border-white/10 pt-4">
              {dayRows.map((row) => {
                const height = Math.max(8, Math.round((Number(row.count) / maxDay) * 148));
                return (
                  <div key={String(row.day)} className="group flex min-w-0 flex-1 flex-col items-center gap-2">
                    <span className="font-mono text-xs text-white/[0.55]">{Number(row.count)}</span>
                    <div className="w-full max-w-10 rounded-t-[0.35rem] bg-[#b8d49d]/70 group-hover:bg-[#dce9c9]" style={{ height }} />
                    <span className="pb-3 text-[11px] text-white/[0.35]">{String(row.label).split(" ")[0]}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section className="overflow-hidden rounded-[1.25rem] border border-border bg-white/[0.72]">
        <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-5 sm:px-6">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-[-0.025em]">Tareas recientes</h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span>{values.completed.toLocaleString("es-MX")} finalizadas</span>
              <span className="flex items-center gap-1.5"><Clock3 className="h-4 w-4" strokeWidth={1.7} />{values.running.toLocaleString("es-MX")} en cola o ejecución</span>
            </p>
          </div>
          <Link href="/campaigns" className="flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:text-foreground">Ver todas <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-muted/[0.45] text-left text-[11px] tracking-[0.08em] text-muted-foreground">
              <tr><th className="px-6 py-3 font-semibold">Nicho</th><th className="px-6 py-3 font-semibold">Ubicación</th><th className="px-6 py-3 font-semibold">Estado</th><th className="px-6 py-3 font-semibold">Leads</th><th className="px-6 py-3 font-semibold">Fecha</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {recentTasks.length === 0 && <tr><td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">No hay tareas todavía.</td></tr>}
              {recentTasks.map((task) => {
                const state = STATUS[String(task.status)] ?? { label: String(task.status), className: "bg-muted text-muted-foreground ring-slate-500/20" };
                return (
                  <tr key={String(task.id)} className="hover:bg-muted/[0.35]">
                    <td className="px-6 py-4 font-medium capitalize">{String(task.keyword)}</td>
                    <td className="px-6 py-4 text-muted-foreground">{task.location ? String(task.location) : "—"}</td>
                    <td className="px-6 py-4"><span className={`inline-flex rounded-[0.45rem] px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${state.className}`}>{state.label}</span></td>
                    <td className="px-6 py-4 font-mono font-medium tabular-nums"><Link href={`/leads?task=${task.id}`} className="text-primary hover:underline">{task.leads_count != null ? String(task.leads_count) : "—"}</Link></td>
                    <td className="px-6 py-4 text-muted-foreground">{task.created_at ? new Date(task.created_at as string).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" }) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Stat({ icon: Icon, label, value, featured = false, footer }: { icon: typeof UsersRound; label: string; value: number; featured?: boolean; footer?: React.ReactNode }) {
  return (
    <div className={`flex flex-col rounded-[1.05rem] border p-5 ${featured ? "border-[#17231c] bg-[#17231c] text-white" : "border-border bg-white/[0.72]"}`}>
      <div className="flex items-start justify-between gap-4">
        <p className={`text-sm font-medium ${featured ? "text-white/[0.55]" : "text-muted-foreground"}`}>{label}</p>
        <span className={`rounded-[0.65rem] p-2 ${featured ? "bg-[#b8d49d]/[0.15] text-[#dce9c9]" : "bg-primary/10 text-primary"}`}><Icon className="h-5 w-5" strokeWidth={1.7} /></span>
      </div>
      <p className="mt-6 font-display text-4xl font-semibold tabular-nums tracking-[-0.05em]">{value.toLocaleString("es-MX")}</p>
      {footer ? <div className="mt-auto">{footer}</div> : null}
    </div>
  );
}

/** Por qué un canal está en cero, sin obligar a abrir la página de exportaciones. */
function BlockerNote({ ready, top }: { ready: number; top?: { label: string; count: number } }) {
  if (ready > 0 || !top) {
    return <p className="mt-3 text-xs text-muted-foreground">Descargables en <Link href="/exports" className="font-semibold text-primary hover:underline">exportaciones</Link>.</p>;
  }
  return (
    <p className="mt-3 text-xs leading-5 text-amber-800">
      {top.count.toLocaleString("es-MX")} frenados: {top.label.toLowerCase()}.{" "}
      <Link href="/exports" className="font-semibold text-primary hover:underline">Ver detalle</Link>
    </p>
  );
}

function EmptyState({ message }: { message: string }) {
  return <div className="flex min-h-40 items-center justify-center rounded-[0.9rem] border border-dashed border-border px-6 text-center text-sm text-muted-foreground">{message}</div>;
}
