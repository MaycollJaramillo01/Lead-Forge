import { redirect } from "next/navigation";
import { Flame, Gauge, Send, TrendingUp } from "lucide-react";
import { requireApprovedSession } from "@/lib/security/session";
import { getSql } from "@/lib/db";
import { OWNER_USER_ID } from "@/lib/auth/owner";

export const dynamic = "force-dynamic";

const DAILY_GOAL = 2000;
const MARKETS_PER_COUNTRY = Math.max(1, Number(process.env.DAILY_NICHE_MARKETS ?? "5"));
const INDUSTRIES_PER_DAY = Math.max(1, Number(process.env.DAILY_NICHE_INDUSTRIES ?? "4"));

interface DayRow {
  day: string;
  leads: number;
}

interface TaskStatusRow {
  status: string;
  c: number;
}

interface ProviderRow {
  provider: string;
  tasks: number;
  avg_leads: string;
}

/**
 * Panel de agencia: métricas del motor de captura completo, a propósito SIN
 * filtro de subcuenta. Es el equivalente al dashboard de agencia frente al de
 * subcuenta, y mide si el pipeline llega a los 2.000 leads/día en total.
 *
 * No hay fuga entre clientes porque la ruta es exclusiva del dueño: cualquier
 * otro usuario, incluido un admin de subcuenta, se va a /dashboard. Si algún
 * día este panel se abre a más gente, todas las consultas de abajo necesitan
 * workspace_id antes.
 */
export default async function StatsPage() {
  const session = await requireApprovedSession();
  if (!session) redirect("/login");
  if (session.user?.id !== OWNER_USER_ID) redirect("/dashboard");

  const sql = getSql();

  const [dailyLeadsRaw, taskStatusRaw, providerYieldRaw, smartleadRaw] = (await Promise.all([
    sql`
      SELECT DATE(created_at)::text AS day, COUNT(*)::int AS leads
      FROM leads
      WHERE created_at >= NOW() - INTERVAL '30 days'
      GROUP BY DATE(created_at)
      ORDER BY day ASC
    `,
    sql`
      SELECT status, COUNT(*)::int AS c
      FROM scrape_tasks
      WHERE created_at >= NOW() - INTERVAL '7 days'
      GROUP BY status
    `,
    sql`
      SELECT provider, COUNT(*)::int AS tasks, COALESCE(AVG(leads_count), 0)::numeric(10,1) AS avg_leads
      FROM scrape_tasks
      WHERE created_at >= NOW() - INTERVAL '14 days'
      GROUP BY provider
      ORDER BY tasks DESC
    `,
    sql`
      SELECT
        COUNT(*) FILTER (WHERE synced_to_smartlead = true)::int AS synced,
        COUNT(*) FILTER (
          WHERE NULLIF(TRIM(email), '') IS NOT NULL
            AND (synced_to_smartlead = false OR synced_to_smartlead IS NULL)
        )::int AS pending
      FROM leads
    `,
  ])) as [
    Array<Record<string, unknown>>,
    Array<Record<string, unknown>>,
    Array<Record<string, unknown>>,
    Array<Record<string, unknown>>,
  ];

  const dailyLeads: DayRow[] = dailyLeadsRaw.map((row) => ({
    day: String(row.day),
    leads: Number(row.leads ?? 0),
  }));
  const taskStatus: TaskStatusRow[] = taskStatusRaw.map((row) => ({
    status: String(row.status),
    c: Number(row.c ?? 0),
  }));
  const providerYield: ProviderRow[] = providerYieldRaw.map((row) => ({
    provider: String(row.provider),
    tasks: Number(row.tasks ?? 0),
    avg_leads: String(row.avg_leads ?? "0"),
  }));
  const smartlead = {
    synced: Number(smartleadRaw[0]?.synced ?? 0),
    pending: Number(smartleadRaw[0]?.pending ?? 0),
  };

  const dayKeyOffset = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const byDay = new Map(dailyLeads.map((row) => [String(row.day).slice(0, 10), row.leads]));
  const today = byDay.get(dayKeyOffset(0)) ?? 0;
  const yesterday = byDay.get(dayKeyOffset(1)) ?? 0;
  const last7 = dailyLeads.filter((row) => String(row.day).slice(0, 10) >= dayKeyOffset(6));
  const avg7 = last7.length ? Math.round(last7.reduce((s, r) => s + r.leads, 0) / 7) : 0;
  const goalPct = Math.min(100, Math.round((today / DAILY_GOAL) * 100));

  const totalTasks = taskStatus.reduce((s, r) => s + r.c, 0);
  const errorTasks = taskStatus.find((r) => r.status === "error")?.c ?? 0;
  const errorRate = totalTasks ? Math.round((errorTasks / totalTasks) * 100) : 0;

  const configuredTasksPerDay = MARKETS_PER_COUNTRY * INDUSTRIES_PER_DAY * 2;
  const maxDayLeads = Math.max(DAILY_GOAL, ...dailyLeads.map((r) => r.leads), 1);

  return (
    <div className="space-y-7">
      <header>
        <p className="text-xs font-semibold tracking-[0.12em] text-primary">ESTADÍSTICAS — SOLO TÚ</p>
        <h1 className="mt-3 font-display text-4xl font-semibold leading-none tracking-[-0.055em] sm:text-5xl">Camino a 2,000 leads/día.</h1>
        <p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground">Progreso real de captura, salud del pipeline y sincronización a Smartlead. Solo tu cuenta ve este panel.</p>
      </header>

      <section className="grid gap-3 sm:grid-cols-4">
        <Stat icon={Flame} label="Hoy" value={today} sub={`${goalPct}% de la meta`} danger={today < DAILY_GOAL / 2} />
        <Stat icon={TrendingUp} label="Ayer" value={yesterday} />
        <Stat icon={Gauge} label="Promedio 7 días" value={avg7} />
        <Stat icon={Send} label="Sincronizados a Smartlead" value={smartlead.synced} sub={`${smartlead.pending} pendientes`} />
      </section>

      <Panel title="Leads capturados por día" subtitle={`Últimos 30 días · línea de meta en ${DAILY_GOAL.toLocaleString("es")}`}>
        <div className="overflow-x-auto">
          <div className="flex h-52 min-w-[42rem] items-end gap-1.5 border-b border-border pb-1">
            {dailyLeads.map((row) => {
              const dayKey = String(row.day).slice(0, 10);
              const heightPct = Math.max(2, Math.round((row.leads / maxDayLeads) * 100));
              const metGoal = row.leads >= DAILY_GOAL;
              return (
                <div key={dayKey} className="flex flex-1 flex-col items-center justify-end gap-1" title={`${dayKey}: ${row.leads} leads`}>
                  <div
                    className={`w-full rounded-t-[0.3rem] ${metGoal ? "bg-primary" : "bg-[#c7d9b5]"}`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex min-w-[42rem] justify-between text-[10px] text-muted-foreground">
            <span>{dailyLeads[0] ? String(dailyLeads[0].day).slice(0, 10) : "—"}</span>
            <span>{dailyLeads.length ? String(dailyLeads[dailyLeads.length - 1].day).slice(0, 10) : "—"}</span>
          </div>
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Salud de tareas (7 días)" subtitle={`${totalTasks} tareas · ${errorRate}% de error`}>
          <div className="divide-y divide-border text-sm">
            {taskStatus.length === 0 && <p className="py-4 text-muted-foreground">Sin actividad en 7 días.</p>}
            {taskStatus.map((row) => (
              <div key={row.status} className="flex items-center justify-between py-2.5">
                <span className={`font-medium ${row.status === "error" ? "text-red-700" : ""}`}>{row.status}</span>
                <span className="font-mono text-muted-foreground">{row.c}</span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Rendimiento por proveedor (14 días)" subtitle="Tareas y leads promedio">
          <div className="divide-y divide-border text-sm">
            {providerYield.length === 0 && <p className="py-4 text-muted-foreground">Sin actividad en 14 días.</p>}
            {providerYield.map((row) => (
              <div key={row.provider} className="flex items-center justify-between py-2.5">
                <span className="font-medium">{row.provider}</span>
                <span className="font-mono text-muted-foreground">{row.tasks} tareas · {row.avg_leads} leads/tarea</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <Panel title="Cobertura diaria configurada" subtitle="src/lib/inngest/functions/runDailyNiche.ts">
        <p className="text-sm leading-6 text-muted-foreground">
          {MARKETS_PER_COUNTRY} mercados × {INDUSTRIES_PER_DAY} industrias × 2 países (US + GB) ={" "}
          <span className="font-mono font-semibold text-foreground">{configuredTasksPerDay} tareas/día</span> encoladas por el cron
          <span className="font-mono"> run-daily-niche</span>. Concurrencia máxima: 5 (límite del plan de Inngest).
        </p>
      </Panel>
    </div>
  );
}

function Panel({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[1.2rem] border border-border bg-white/[0.72] p-5 sm:p-6">
      <div className="mb-4"><h2 className="font-display text-xl font-semibold tracking-[-0.025em]">{title}</h2><p className="text-xs text-muted-foreground">{subtitle}</p></div>
      {children}
    </section>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  sub,
  danger = false,
}: {
  icon: typeof Flame;
  label: string;
  value: string | number;
  sub?: string;
  danger?: boolean;
}) {
  return (
    <article className="rounded-[1rem] border border-border bg-white/[0.74] p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-muted-foreground">{label}</p>
          <p className={`mt-2 font-mono text-3xl font-semibold tabular-nums ${danger ? "text-red-700" : ""}`}>{value}</p>
          {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
        </div>
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-[0.7rem] ${danger ? "bg-red-50 text-red-700" : "bg-primary/10 text-primary"}`}><Icon className="h-5 w-5" /></span>
      </div>
    </article>
  );
}
