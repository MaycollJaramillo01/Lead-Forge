import Link from "next/link";
import { AlertTriangle, ArrowRight, ArrowUpRight, Clock3, Mail, Phone, Plus } from "lucide-react";
import type { OutreachReadiness } from "@/lib/outreach/readiness";

const number = new Intl.NumberFormat("es-MX");

export interface DashboardData {
  totals: { total: number; today: number; completed: number; running: number; failed: number; stuck: number; zeroMarkets: number };
  goal: number;
  niches: Array<{ niche: string; count: number }>;
  days: Array<{ label: string; day: string; count: number }>;
  tasks: Array<{ id: string; keyword: string; location: string | null; status: string; leads: number | null; createdAt: string | null }>;
  readiness: OutreachReadiness;
}

const STATUS: Record<string, { label: string; dot: string; text: string }> = {
  completed: { label: "Completado", dot: "bg-emerald-500", text: "text-emerald-700" },
  running: { label: "Ejecutando", dot: "bg-amber-500", text: "text-amber-700" },
  queued: { label: "En cola", dot: "bg-slate-400", text: "text-slate-600" },
  error: { label: "Error", dot: "bg-red-500", text: "text-red-700" },
};

/**
 * Gráfico de área en SVG para la actividad semanal. Reemplaza las barras
 * hechas con divs de altura fija: escala sola, muestra la tendencia y no
 * depende de ninguna librería.
 */
function ActivityChart({ days }: { days: DashboardData["days"] }) {
  if (days.length < 2) {
    return (
      <div className="flex h-full min-h-36 items-center justify-center text-sm text-white/40">
        Se necesita más de un día de actividad.
      </div>
    );
  }
  const width = 100;
  const height = 40;
  const max = Math.max(1, ...days.map((d) => d.count));
  const points = days.map((d, i) => ({
    x: (i / (days.length - 1)) * width,
    y: height - (d.count / max) * (height - 4) - 2,
    ...d,
  }));
  const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
  const area = `${line} L${width},${height} L0,${height} Z`;

  return (
    <div className="flex h-full flex-col">
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="h-24 w-full sm:h-28" role="img" aria-label="Leads capturados por día en los últimos 7 días">
        <defs>
          <linearGradient id="activity-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#b8d49d" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#b8d49d" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#activity-fill)" />
        <path d={line} fill="none" stroke="#b8d49d" strokeWidth="1.2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={points[points.length - 1].x} cy={points[points.length - 1].y} r="1.6" fill="#dce9c9" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-2 flex justify-between text-[11px] tabular-nums text-white/35">
        {points.map((p) => (
          <span key={p.day} className="flex-1 text-center first:text-left last:text-right">
            {p.label.split(" ")[0]}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Cuántos leads salen a una campaña. En cero el número no explica nada, así
 * que la tarjeta pasa a mostrar el bloqueo como el mensaje principal en vez
 * de una barra vacía y un "0%" que se lee como error.
 */
function LaneCard({
  icon: Icon,
  title,
  ready,
  blockers,
}: {
  icon: typeof Phone;
  title: string;
  ready: number;
  blockers: OutreachReadiness["call"]["blockers"];
}) {
  const blocked = blockers.reduce((sum, b) => sum + b.count, 0);
  const total = ready + blocked;
  const top = blockers[0];

  return (
    <article className="flex flex-col rounded-[1.05rem] border border-border bg-white/[0.72] p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{title}</p>
        <span className={`rounded-[0.6rem] p-1.5 ${ready > 0 ? "bg-primary/10 text-primary" : "bg-amber-100 text-amber-700"}`}>
          <Icon className="h-4 w-4" strokeWidth={1.8} />
        </span>
      </div>

      <div className="mt-5 flex items-baseline gap-2">
        <p className={`font-display text-4xl font-semibold tabular-nums tracking-[-0.05em] ${ready > 0 ? "" : "text-muted-foreground/50"}`}>
          {number.format(ready)}
        </p>
        <p className="text-sm text-muted-foreground">de {number.format(total)}</p>
      </div>

      {ready > 0 ? (
        <>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(1.5, (ready / Math.max(1, total)) * 100)}%` }} />
          </div>
          {top ? (
            <p className="mt-3 text-xs leading-5 text-muted-foreground">
              Principal freno — {top.label.toLowerCase()}: <span className="tabular-nums">{number.format(top.count)}</span>
            </p>
          ) : null}
        </>
      ) : (
        <div className="mt-4 rounded-[0.7rem] bg-amber-50 px-3.5 py-3">
          <p className="text-xs font-semibold text-amber-900">Nada exportable todavía</p>
          {top ? (
            <p className="mt-1 text-xs leading-5 text-amber-800">
              {top.label}: <span className="font-semibold tabular-nums">{number.format(top.count)}</span>
              {top.hint ? <span className="mt-1 block text-amber-700/90">{top.hint}</span> : null}
            </p>
          ) : null}
        </div>
      )}

      <Link href="/exports" className="mt-auto inline-flex items-center gap-1 pt-4 text-xs font-semibold text-primary hover:text-foreground">
        Ver exportaciones <ArrowUpRight className="h-3.5 w-3.5" />
      </Link>
    </article>
  );
}

export function DashboardView({ totals, goal, niches, days, tasks, readiness }: DashboardData) {
  const goalPercent = Math.min(100, Math.round((totals.today / goal) * 100));
  const maxNiche = Math.max(1, ...niches.map((n) => n.count));
  const nicheTotal = niches.reduce((sum, n) => sum + n.count, 0);

  return (
    <div className="space-y-6">
      <header className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-primary">CENTRO DE OPERACIONES</p>
          <h1 className="mt-3 max-w-3xl font-display text-4xl font-semibold leading-none tracking-[-0.055em] sm:text-5xl">Lo importante, sin ruido.</h1>
        </div>
        <Link href="/campaigns" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[0.75rem] bg-foreground px-5 text-sm font-semibold text-white hover:-translate-y-0.5 hover:bg-primary active:translate-y-0">
          <Plus className="h-4 w-4" strokeWidth={1.8} /> Nueva búsqueda
        </Link>
      </header>

      {totals.stuck > 0 || totals.failed > 0 || totals.zeroMarkets > 0 ? (
        <div className="flex items-start gap-3 rounded-[0.9rem] border border-amber-300/70 bg-amber-50 px-5 py-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" strokeWidth={1.8} />
          <p className="text-sm leading-6 text-amber-900">
            {totals.stuck > 0 ? <><strong className="font-semibold">{totals.stuck}</strong> {totals.stuck === 1 ? "tarea atascada" : "tareas atascadas"}. </> : null}
            {totals.failed > 0 ? <><strong className="font-semibold">{totals.failed}</strong> con error en 24 h. </> : null}
            {totals.zeroMarkets > 0 ? <><strong className="font-semibold">{totals.zeroMarkets}</strong> {totals.zeroMarkets === 1 ? "mercado que antes producía devolvió" : "mercados que antes producían devolvieron"} cero en 24 h — puede ser dedupe normal o un límite geográfico roto. </> : null}
            El reconciliador reencola lo atascado; si persiste, revisá la cola en segundo plano.
          </p>
        </div>
      ) : null}

      {/* Meta del día: la métrica que manda, con la tendencia al lado. */}
      <section className="grid gap-px overflow-hidden rounded-[1.25rem] bg-[#17231c] text-white lg:grid-cols-[0.95fr_1.05fr]">
        <div className="p-6 sm:p-7">
          <div className="flex items-center justify-between gap-4">
            <p className="text-xs font-semibold tracking-[0.1em] text-[#b8d49d]">CAPTURA DE HOY</p>
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums ${goalPercent >= 100 ? "bg-[#b8d49d] text-[#17231c]" : "bg-white/10 text-white/70"}`}>
              {goalPercent}% de la meta
            </span>
          </div>

          <div className="mt-6 flex items-baseline gap-2.5">
            <p className="font-display text-6xl font-semibold tabular-nums leading-none tracking-[-0.055em]">{number.format(totals.today)}</p>
            <p className="text-sm text-white/40">/ {number.format(goal)}</p>
          </div>

          <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/10">
            <div className={`h-full rounded-full ${goalPercent >= 100 ? "bg-[#b8d49d]" : "bg-[#8fbb6d]"}`} style={{ width: `${Math.max(1.5, goalPercent)}%` }} />
          </div>

          <p className="mt-5 border-t border-white/10 pt-4 text-sm text-white/45">
            {number.format(totals.total)} leads en la base ·{" "}
            <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" strokeWidth={1.8} />{number.format(totals.running)} en cola</span>
          </p>
        </div>

        <div className="border-t border-white/[0.07] p-6 sm:p-7 lg:border-l lg:border-t-0">
          <p className="text-xs font-semibold tracking-[0.1em] text-white/35">ÚLTIMOS 7 DÍAS</p>
          <div className="mt-4"><ActivityChart days={days} /></div>
        </div>
      </section>

      {/* Lo vendible hoy, separado de lo capturado. */}
      <section aria-label="Listos para campaña" className="grid gap-4 sm:grid-cols-2">
        <LaneCard icon={Phone} title="Listos para llamadas" ready={readiness.call.ready} blockers={readiness.call.blockers} />
        <LaneCard icon={Mail} title="Listos para cold email" ready={readiness.email.ready} blockers={readiness.email.blockers} />
      </section>

      <section className="grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="rounded-[1.25rem] border border-border bg-white/[0.72] p-5 sm:p-6">
          <h2 className="font-display text-xl font-semibold tracking-[-0.025em]">Leads por nicho</h2>
          <p className="mt-1 text-sm text-muted-foreground">Dónde se concentra la oportunidad</p>
          {niches.length === 0 ? (
            <EmptyState message="Aún no hay datos por nicho." />
          ) : (
            <ul className="mt-6 space-y-4">
              {niches.map((row) => (
                <li key={row.niche}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-4 text-sm">
                    <span className="truncate font-medium capitalize">{row.niche.replace(/_/g, " ")}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {number.format(row.count)}
                      {nicheTotal > 0 ? <span className="ml-1.5 text-xs text-muted-foreground/60">{Math.round((row.count / nicheTotal) * 100)}%</span> : null}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary/85" style={{ width: `${Math.max(2, Math.round((row.count / maxNiche) * 100))}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="overflow-hidden rounded-[1.25rem] border border-border bg-white/[0.72]">
          <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-5 sm:px-6">
            <div>
              <h2 className="font-display text-xl font-semibold tracking-[-0.025em]">Tareas recientes</h2>
              <p className="mt-1 text-sm text-muted-foreground">{number.format(totals.completed)} finalizadas en total</p>
            </div>
            <Link href="/campaigns" className="flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:text-foreground">
              Ver todas <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-left text-[11px] tracking-[0.08em] text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="px-5 py-3 font-semibold sm:px-6">NICHO</th>
                  <th className="px-5 py-3 font-semibold">UBICACIÓN</th>
                  <th className="px-5 py-3 font-semibold">ESTADO</th>
                  <th className="px-5 py-3 text-right font-semibold sm:px-6">LEADS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {tasks.length === 0 && (
                  <tr><td colSpan={4} className="px-6 py-12 text-center text-muted-foreground">No hay tareas todavía.</td></tr>
                )}
                {tasks.map((task) => {
                  const state = STATUS[task.status] ?? { label: task.status, dot: "bg-slate-400", text: "text-slate-600" };
                  return (
                    <tr key={task.id} className="hover:bg-muted/[0.35]">
                      <td className="px-5 py-3.5 font-medium capitalize sm:px-6">
                        {task.keyword.replace(/_/g, " ")}
                        {task.createdAt ? (
                          <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                            {new Date(task.createdAt).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" })}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-5 py-3.5 text-muted-foreground">{task.location ?? "—"}</td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${state.text}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${state.dot}`} /> {state.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums sm:px-6">
                        {task.leads != null ? (
                          <Link href={`/leads?task=${task.id}`} className="font-medium text-primary hover:underline">{number.format(task.leads)}</Link>
                        ) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return <div className="mt-6 flex min-h-32 items-center justify-center rounded-[0.9rem] border border-dashed border-border px-6 text-center text-sm text-muted-foreground">{message}</div>;
}
