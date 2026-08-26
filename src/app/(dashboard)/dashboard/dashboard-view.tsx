import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock3,
  Database,
  Mail,
  MapPinned,
  Phone,
  Plus,
  Search,
  ShieldAlert,
} from "lucide-react";
import { StatusBadge } from "@/components/operational-state";
import type { OutreachReadiness } from "@/lib/outreach/readiness";
import { type CountryStat } from "./country-map";
import { CityMap, type City } from "./city-map";

const number = new Intl.NumberFormat("es-MX");
const pct = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 0 });

export interface DashboardData {
  totals: { total: number; today: number; completed: number; running: number; failed: number; stuck: number; zeroMarkets: number };
  goal: number;
  yesterday: number;
  countries: CountryStat[];
  cities: City[];
  niches: Array<{ niche: string; count: number }>;
  days: Array<{ label: string; day: string; count: number }>;
  tasks: Array<{ id: string; keyword: string; location: string | null; status: string; leads: number | null; createdAt: string | null }>;
  readiness: OutreachReadiness;
}

const STATUS: Record<string, { label: string; tone: "neutral" | "success" | "warning" | "danger" }> = {
  completed: { label: "Completada", tone: "success" },
  running: { label: "Ejecutando", tone: "warning" },
  queued: { label: "En cola", tone: "neutral" },
  error: { label: "Error", tone: "danger" },
};

function Metric({ label, value, detail, accent = false }: { label: string; value: string; detail: string; accent?: boolean }) {
  return (
    <div className="min-w-0 px-4 py-4 sm:px-5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">{label}</p>
      <p className={`mt-2 font-mono text-[1.75rem] font-semibold leading-none tabular-nums tracking-[-0.04em] ${accent ? "text-primary" : "text-foreground"}`}>{value}</p>
      <p className="mt-2 truncate text-xs text-muted-foreground" title={detail}>{detail}</p>
    </div>
  );
}

function QueueItem({
  icon: Icon,
  label,
  detail,
  count,
  href,
  tone = "neutral",
}: {
  icon: typeof Clock3;
  label: string;
  detail: string;
  count: number;
  href: string;
  tone?: "neutral" | "warning" | "danger" | "success";
}) {
  const iconTone = tone === "danger" ? "text-danger" : tone === "warning" ? "text-warning" : tone === "success" ? "text-success" : "text-trace";
  return (
    <li>
      <Link href={href} className="group grid min-h-16 grid-cols-[auto_1fr_auto_auto] items-center gap-3 border-t border-border px-4 py-3 first:border-t-0 hover:bg-surface-2 sm:px-5">
        <Icon className={`h-4 w-4 ${iconTone}`} strokeWidth={1.7} aria-hidden="true" />
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-foreground">{label}</span>
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">{detail}</span>
        </span>
        <span className="font-mono text-sm font-semibold tabular-nums text-secondary">{number.format(count)}</span>
        <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
      </Link>
    </li>
  );
}

function ReadinessLane({
  label,
  ready,
  blockers,
  icon: Icon,
}: {
  label: string;
  ready: number;
  blockers: OutreachReadiness["call"]["blockers"];
  icon: typeof Phone;
}) {
  const blocked = blockers.reduce((sum, blocker) => sum + blocker.count, 0);
  const total = ready + blocked;
  const readyPct = total > 0 ? Math.round((ready / total) * 100) : 0;
  const top = [...blockers].sort((a, b) => b.count - a.count).find((item) => item.count > 0);
  return (
    <Link href="/exports" className="group block border-t border-border px-4 py-4 first:border-t-0 hover:bg-surface-2 sm:px-5">
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-success" strokeWidth={1.7} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-4">
            <p className="text-sm font-semibold">{label}</p>
            <p className="font-mono text-sm font-semibold tabular-nums"><span className="text-success">{number.format(ready)}</span><span className="text-muted-foreground"> / {number.format(total)}</span></p>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden bg-surface-3" aria-label={`${readyPct}% listo`}>
            <div className="h-full bg-success" style={{ width: `${readyPct}%` }} />
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 text-xs text-muted-foreground">
            <span className="truncate">{top ? `${top.label}: ${number.format(top.count)}` : "Sin bloqueadores"}</span>
            <span className="shrink-0 text-primary group-hover:underline">Revisar</span>
          </div>
        </div>
      </div>
    </Link>
  );
}

function CaptureChart({ days, goal }: { days: DashboardData["days"]; goal: number }) {
  const width = 720;
  const height = 210;
  const pad = { top: 24, right: 16, bottom: 30, left: 16 };
  const plotWidth = width - pad.left - pad.right;
  const plotHeight = height - pad.top - pad.bottom;
  const max = Math.max(goal, ...days.map((day) => day.count), 1) * 1.08;
  const points = days.map((day, index) => ({
    ...day,
    x: pad.left + (index / Math.max(1, days.length - 1)) * plotWidth,
    y: pad.top + plotHeight - (day.count / max) * plotHeight,
  }));
  const path = points.map((point, index) => `${index ? "L" : "M"}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
  const goalY = pad.top + plotHeight - (goal / max) * plotHeight;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Captura diaria de los últimos siete días comparada con la meta">
      <line x1={pad.left} x2={width - pad.right} y1={goalY} y2={goalY} stroke="var(--lf-border-strong)" strokeDasharray="4 5" strokeWidth="1" />
      <text x={pad.left} y={Math.max(10, goalY - 7)} fill="var(--lf-text-muted)" fontSize="9" fontFamily="var(--font-mono), monospace">META {number.format(goal)}</text>
      <path d={path} fill="none" stroke="var(--lf-brand-ember)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      {points.map((point) => (
        <g key={point.day}>
          <rect x={point.x - 2.5} y={point.y - 2.5} width="5" height="5" rx="1" fill="var(--lf-brand-ember)" />
          <text x={point.x} y={height - 8} textAnchor="middle" fill="var(--lf-text-muted)" fontSize="9" fontFamily="var(--font-mono), monospace">{point.label.split(" ")[0]}</text>
        </g>
      ))}
    </svg>
  );
}

export function DashboardView({ totals, goal, yesterday, cities, niches, days, tasks, readiness }: DashboardData) {
  const goalPercent = Math.min(100, Math.round((totals.today / Math.max(goal, 1)) * 100));
  const deltaYesterday = yesterday > 0 ? Math.round(((totals.today - yesterday) / yesterday) * 100) : null;
  const callBlocked = readiness.call.blockers.reduce((sum, blocker) => sum + blocker.count, 0);
  const emailBlocked = readiness.email.blockers.reduce((sum, blocker) => sum + blocker.count, 0);
  const exceptionCount = totals.failed + totals.stuck + totals.zeroMarkets;
  const maxNiche = Math.max(1, ...niches.map((row) => row.count));
  const totalWeek = days.reduce((sum, day) => sum + day.count, 0);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="eyebrow">Briefing operativo</p>
          <h1 className="page-title mt-2">Estado del workspace</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {new Date().toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" })} · Decide dónde intervenir antes de abrir nuevos lotes.
          </p>
        </div>
        <Link href="/campaigns" className="btn-primary">
          <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" /> Nueva búsqueda
        </Link>
      </header>

      {exceptionCount > 0 ? (
        <section className="flex flex-wrap items-center gap-3 rounded-md border border-warning/25 bg-warning-soft px-4 py-3 text-sm" aria-label="Excepciones operativas">
          <ShieldAlert className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-secondary"><strong className="text-warning">Atención requerida.</strong> {totals.failed} con error, {totals.stuck} atascadas y {totals.zeroMarkets} mercados sin rendimiento en las últimas 24 horas.</p>
          <Link href="/campaigns" className="inline-flex items-center gap-1 text-xs font-semibold text-warning hover:underline">Inspeccionar tareas <ArrowRight className="h-3.5 w-3.5" /></Link>
        </section>
      ) : (
        <section className="flex items-center gap-3 rounded-md border border-success/20 bg-success-soft px-4 py-3 text-sm">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
          <p className="text-secondary"><strong className="text-success">Sin excepciones críticas.</strong> No hay tareas fallidas, atascadas ni mercados en cero detectados en 24 horas.</p>
        </section>
      )}

      <section className="grid overflow-hidden rounded-lg border border-border bg-surface sm:grid-cols-2 xl:grid-cols-4 xl:divide-x xl:divide-border" aria-label="Resumen del workspace">
        <Metric label="Captura hoy" value={number.format(totals.today)} detail={`${goalPercent}% de la meta diaria`} accent />
        <Metric label="Inventario" value={number.format(totals.total)} detail={`${number.format(totalWeek)} agregados en 7 días`} />
        <Metric label="Tareas activas" value={number.format(totals.running)} detail={totals.running ? "En cola o ejecución" : "Sin trabajo en curso"} />
        <Metric label="Tareas completadas" value={number.format(totals.completed)} detail={deltaYesterday == null ? "Sin comparación diaria" : `${deltaYesterday >= 0 ? "+" : ""}${pct.format(deltaYesterday)}% de captura vs. ayer`} />
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(20rem,0.8fr)]">
        <article className="overflow-hidden rounded-lg border border-border bg-surface">
          <div className="flex items-center justify-between gap-4 border-b border-border px-4 py-4 sm:px-5">
            <div><h2 className="section-title">Cola operativa</h2><p className="mt-1 text-xs text-muted-foreground">Excepciones y siguientes puntos de control.</p></div>
            <StatusBadge label={`${exceptionCount} excepciones`} tone={exceptionCount ? "warning" : "success"} />
          </div>
          <ul>
            {totals.failed > 0 && <QueueItem icon={AlertTriangle} label="Búsquedas con error" detail="Revisar motivo y reintento disponible" count={totals.failed} href="/campaigns" tone="danger" />}
            {totals.stuck > 0 && <QueueItem icon={Clock3} label="Tareas sin avance" detail="El reconciliador intenta recuperarlas" count={totals.stuck} href="/campaigns" tone="warning" />}
            {totals.zeroMarkets > 0 && <QueueItem icon={MapPinned} label="Mercados con rendimiento cero" detail="Antes producían resultados; revisar fuente o cobertura" count={totals.zeroMarkets} href="/campaigns" tone="warning" />}
            <QueueItem icon={Search} label="Búsquedas activas" detail="Trabajo en cola o ejecución" count={totals.running} href="/campaigns" />
            <QueueItem icon={Phone} label="Bloqueadores de llamada" detail="Formato, DNC, zona horaria u horario local" count={callBlocked} href="/exports" />
            <QueueItem icon={Mail} label="Bloqueadores de email" detail="Contacto no encontrado o no verificado" count={emailBlocked} href="/exports" />
          </ul>
        </article>

        <article className="overflow-hidden rounded-lg border border-border bg-surface">
          <div className="border-b border-border px-4 py-4 sm:px-5">
            <h2 className="section-title">Preparación de contacto</h2>
            <p className="mt-1 text-xs text-muted-foreground">Qué parte del inventario puede activarse ahora.</p>
          </div>
          <ReadinessLane label="Llamada" ready={readiness.call.ready} blockers={readiness.call.blockers} icon={Phone} />
          <ReadinessLane label="Cold email" ready={readiness.email.ready} blockers={readiness.email.blockers} icon={Mail} />
          <div className="border-t border-border px-4 py-3 sm:px-5">
            <Link href="/exports" className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline">Abrir enriquecimiento y activación <ArrowRight className="h-3.5 w-3.5" /></Link>
          </div>
        </article>
      </section>

      <section className="overflow-hidden rounded-lg border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-4 py-4 sm:px-5">
          <div><h2 className="section-title">Tareas recientes</h2><p className="mt-1 text-xs text-muted-foreground">Estado, rendimiento y acceso al lote original.</p></div>
          <Link href="/campaigns" className="btn-ghost">Ver historial <ArrowRight className="h-3.5 w-3.5" /></Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[46rem] text-sm">
            <thead className="table-head"><tr><th className="px-4 py-2.5 sm:px-5">Búsqueda</th><th className="px-4 py-2.5">Ubicación</th><th className="px-4 py-2.5">Estado</th><th className="px-4 py-2.5 text-right">Leads</th><th className="px-4 py-2.5 text-right sm:px-5">Captura</th></tr></thead>
            <tbody>
              {tasks.length === 0 ? <tr><td colSpan={5} className="px-5 py-12 text-center text-sm text-muted-foreground">No hay tareas todavía. Crea una búsqueda para iniciar el flujo.</td></tr> : null}
              {tasks.map((task) => {
                const state = STATUS[task.status] ?? { label: task.status, tone: "neutral" as const };
                return (
                  <tr key={task.id} className="table-row h-12">
                    <td className="px-4 py-2.5 font-medium capitalize sm:px-5">{task.keyword.replace(/_/g, " ")}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{task.location ?? "—"}</td>
                    <td className="px-4 py-2.5"><StatusBadge label={state.label} tone={state.tone} /></td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{task.leads != null ? <Link href={`/leads?task=${task.id}`} className="font-semibold text-primary hover:underline">{number.format(task.leads)}</Link> : "—"}</td>
                    <td className="px-4 py-2.5 text-right text-xs text-muted-foreground sm:px-5">{task.createdAt ? new Date(task.createdAt).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" }) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)]">
        <article className="rounded-lg border border-border bg-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="section-title">¿La captura sostiene el ritmo?</h2><p className="mt-1 text-xs text-muted-foreground">Últimos siete días contra la meta diaria.</p></div>
            <Link href="/stats" className="text-xs font-semibold text-primary hover:underline">Abrir analítica</Link>
          </div>
          <div className="mt-4"><CaptureChart days={days} goal={goal} /></div>
        </article>

        <article className="rounded-lg border border-border bg-surface p-4 sm:p-5">
          <div className="flex items-center gap-2"><Database className="h-4 w-4 text-trace" aria-hidden="true" /><h2 className="section-title">Concentración por nicho</h2></div>
          <p className="mt-1 text-xs text-muted-foreground">Dónde está acumulado el inventario.</p>
          {niches.length ? (
            <ul className="mt-5 space-y-4">
              {niches.map((row) => (
                <li key={row.niche}>
                  <div className="flex items-baseline justify-between gap-3 text-xs"><span className="truncate font-medium capitalize">{row.niche.replace(/_/g, " ")}</span><span className="font-mono tabular-nums text-muted-foreground">{number.format(row.count)}</span></div>
                  <div className="mt-2 h-1 bg-surface-3"><div className="h-full bg-trace" style={{ width: `${Math.max(2, Math.round((row.count / maxNiche) * 100))}%` }} /></div>
                </li>
              ))}
            </ul>
          ) : <p className="mt-5 text-sm text-muted-foreground">No hay distribución por nicho todavía.</p>}
        </article>
      </section>

      <section className="overflow-hidden rounded-lg border border-border bg-surface">
        <div className="flex items-center justify-between gap-4 border-b border-border px-4 py-4 sm:px-5">
          <div><h2 className="section-title">¿Dónde está el inventario contactable?</h2><p className="mt-1 text-xs text-muted-foreground">Cobertura geográfica por ciudad; los clústeres representan volumen.</p></div>
          <StatusBadge label={`${cities.length} ciudades`} tone="info" />
        </div>
        <div className="p-3 sm:p-4"><CityMap cities={cities} /></div>
      </section>
    </div>
  );
}
