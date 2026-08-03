import Link from "next/link";
import { AlertTriangle, ArrowRight, ArrowUpRight, Clock3, Mail, Phone } from "lucide-react";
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

function ActivityChart({ days }: { days: DashboardData["days"] }) {
  if (days.length < 2) {
    return (
      <div className="flex h-full min-h-32 items-center justify-center text-sm text-white/30">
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
            <stop offset="0%" stopColor="#cfe0b8" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#cfe0b8" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#activity-fill)" />
        <path d={line} fill="none" stroke="#cfe0b8" strokeWidth="1" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={points[points.length - 1].x} cy={points[points.length - 1].y} r="1.5" fill="#e4eccf" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-2 flex justify-between text-[11px] tabular-nums text-white/[0.28]">
        {points.map((p) => (
          <span key={p.day} className="flex-1 text-center first:text-left last:text-right">
            {p.label.split(" ")[0]}
          </span>
        ))}
      </div>
    </div>
  );
}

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
    <div className="flex flex-col rounded-[1.25rem] bg-gradient-to-br from-primary/[0.05] via-primary/[0.02] to-transparent p-[1.5px] shadow-[0_2px_12px_hsl(148,20%,9%,0.03)] transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] hover:shadow-[0_8px_32px_hsl(148,20%,9%,0.06)] hover:-translate-y-[2px]">
      <div className="flex flex-col rounded-[calc(1.25rem-0.375rem)] bg-background p-6 shadow-[inset_0_1px_1px_rgba(255,255,255,0.5)] h-full">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-foreground/55">{title}</p>
          <span className={`rounded-[0.75rem] p-2 transition-colors duration-300 ${ready > 0 ? "bg-primary/[0.07] text-primary" : "bg-amber-100/70 text-amber-700"}`}>
            <Icon className="h-4 w-4" strokeWidth={1.3} />
          </span>
        </div>

        <div className="mt-5 flex items-baseline gap-2">
          <p className={`font-display text-4xl font-semibold tabular-nums tracking-[-0.05em] ${ready > 0 ? "" : "text-foreground/25"}`}>
            {number.format(ready)}
          </p>
          <p className="text-sm text-foreground/35">de {number.format(total)}</p>
        </div>

        {ready > 0 ? (
          <>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary shadow-[0_0_8px_hsla(151,42%,28%,0.25)] transition-all duration-700 ease-[cubic-bezier(0.32,0.72,0,1)]" style={{ width: `${Math.max(1.5, (ready / Math.max(1, total)) * 100)}%` }} />
            </div>
            {top ? (
              <p className="mt-3 text-xs leading-5 text-foreground/35">
                Principal freno — {top.label.toLowerCase()}: <span className="tabular-nums font-mono">{number.format(top.count)}</span>
              </p>
            ) : null}
          </>
        ) : (
          <div className="mt-4 rounded-[0.9rem] bg-amber-50/80 px-4 py-3">
            <p className="text-xs font-semibold text-amber-900">Nada exportable todavía</p>
            {top ? (
              <p className="mt-1 text-xs leading-5 text-amber-800/80">
                {top.label}: <span className="font-semibold tabular-nums">{number.format(top.count)}</span>
                {top.hint ? <span className="mt-1 block text-amber-700/70">{top.hint}</span> : null}
              </p>
            ) : null}
          </div>
        )}

        <Link href="/exports" className="group mt-auto inline-flex items-center gap-2 pt-5 text-xs font-semibold text-primary/70 transition-colors duration-300 hover:text-[#17231c]">
          Ver exportaciones
          <span className="grid h-5 w-5 place-items-center rounded-full bg-primary/[0.06] transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-0.5 group-hover:bg-primary/10">
            <ArrowUpRight className="h-3 w-3" strokeWidth={1.3} />
          </span>
        </Link>
      </div>
    </div>
  );
}

export function DashboardView({ totals, goal, niches, days, tasks, readiness }: DashboardData) {
  const goalPercent = Math.min(100, Math.round((totals.today / goal) * 100));
  const maxNiche = Math.max(1, ...niches.map((n) => n.count));
  const nicheTotal = niches.reduce((sum, n) => sum + n.count, 0);

  return (
    <div className="space-y-6">
      {/* Page header — editorial split */}
      <header className="grid gap-6 lg:grid-cols-[1fr_auto]" style={{ animationDelay: "0ms" }}>
        <div className="animate-reveal-up">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/[0.08] bg-primary/[0.03] px-4 py-1.5 text-[10px] font-semibold tracking-[0.16em] text-primary/80">
            <span className="h-1.5 w-1.5 rounded-full bg-primary/60" />
            CENTRO DE OPERACIONES
          </div>
          <h1 className="max-w-3xl font-display text-4xl font-semibold leading-none tracking-[-0.055em] sm:text-5xl">
            Lo importante, sin ruido.
          </h1>
        </div>
        <Link
          href="/campaigns"
          className="animate-reveal-up group inline-flex min-h-12 items-center gap-2.5 rounded-2xl bg-foreground px-6 text-sm font-semibold text-[#f3f4ed] transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] hover:-translate-y-[2px] hover:shadow-2xl hover:shadow-foreground/15 active:translate-y-0 active:scale-[0.98]"
          style={{ animationDelay: "100ms" }}
        >
          Nueva búsqueda
          <span className="grid h-6 w-6 place-items-center rounded-full bg-white/[0.12] transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-0.5 group-hover:scale-110">
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.4} />
          </span>
        </Link>
      </header>

      {/* Alert banner */}
      {totals.stuck > 0 || totals.failed > 0 || totals.zeroMarkets > 0 ? (
        <div className="animate-reveal-up flex items-start gap-3 rounded-2xl border border-amber-300/50 bg-amber-50/80 px-5 py-4" style={{ animationDelay: "150ms" }}>
          <AlertTriangle className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-600" strokeWidth={1.3} />
          <p className="text-sm leading-6 text-amber-900/90">
            {totals.stuck > 0 ? <><strong className="font-semibold">{totals.stuck}</strong> {totals.stuck === 1 ? "tarea atascada" : "tareas atascadas"}. </> : null}
            {totals.failed > 0 ? <><strong className="font-semibold">{totals.failed}</strong> con error en 24 h. </> : null}
            {totals.zeroMarkets > 0 ? <><strong className="font-semibold">{totals.zeroMarkets}</strong> {totals.zeroMarkets === 1 ? "mercado que antes producía devolvió" : "mercados que antes producían devolvieron"} cero en 24 h. </> : null}
            El reconciliador reencola lo atascado; si persiste, revisá la cola en segundo plano.
          </p>
        </div>
      ) : null}

      {/* Hero metric dark card — double-bezel dark */}
      <section className="animate-reveal-up" style={{ animationDelay: "200ms" }}>
        <div className="overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-white/[0.06] via-transparent to-white/[0.02] p-[2px] shadow-[0_2px_16px_rgba(0,0,0,0.2)]">
          <div className="grid gap-px overflow-hidden rounded-[calc(1.75rem-0.375rem)] bg-[#0e1914] text-white shadow-[inset_0_1px_2px_rgba(255,255,255,0.04)] lg:grid-cols-[1fr_1fr]">
            <div className="p-7">
              <div className="flex items-center justify-between gap-4">
                <p className="text-[10px] font-semibold tracking-[0.14em] text-[#cfe0b8] uppercase">Captura de hoy</p>
                <span className={`rounded-full px-3 py-1 text-[10px] font-semibold tabular-nums transition-colors duration-500 ${goalPercent >= 100 ? "bg-[#cfe0b8] text-[#0e1914]" : "bg-white/[0.06] text-white/[0.5]"}`}>
                  {goalPercent}% de la meta
                </span>
              </div>

              <div className="mt-6 flex items-baseline gap-3">
                <p className="font-display text-6xl font-semibold tabular-nums leading-none tracking-[-0.055em]">{number.format(totals.today)}</p>
                <p className="text-sm text-white/[0.25]">/ {number.format(goal)}</p>
              </div>

              <div className="mt-6 h-2 overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className="h-full rounded-full transition-all duration-1000 ease-[cubic-bezier(0.32,0.72,0,1)]"
                  style={{
                    width: `${Math.max(1.5, goalPercent)}%`,
                    background: goalPercent >= 100 ? "#cfe0b8" : "#8fcb6a",
                    boxShadow: goalPercent >= 100 ? "0 0 12px rgba(207,224,184,0.25)" : "none",
                  }}
                />
              </div>

              <p className="mt-5 border-t border-white/[0.06] pt-4 text-sm text-white/[0.3]">
                {number.format(totals.total)} leads en la base ·{" "}
                <span className="inline-flex items-center gap-1.5">
                  <Clock3 className="h-3.5 w-3.5" strokeWidth={1.2} />
                  {number.format(totals.running)} en cola
                </span>
              </p>
            </div>

            <div className="border-t border-white/[0.05] p-7 lg:border-l lg:border-t-0">
              <p className="text-[10px] font-semibold tracking-[0.14em] text-white/[0.22] uppercase">Últimos 7 días</p>
              <div className="mt-5">
                <ActivityChart days={days} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Lane cards — attracted bent */}
      <section aria-label="Listos para campaña" style={{ animationDelay: "300ms" }} className="animate-reveal-up grid gap-4 sm:grid-cols-2">
        <LaneCard icon={Phone} title="Listos para llamadas" ready={readiness.call.ready} blockers={readiness.call.blockers} />
        <LaneCard icon={Mail} title="Listos para email en frío" ready={readiness.email.ready} blockers={readiness.email.blockers} />
      </section>

      {/* Bento grid: niches + tasks */}
      <div className="dashboard-bento animate-reveal-up" style={{ animationDelay: "400ms" }}>
        {/* Niches */}
        <div className="rounded-[1.25rem] bg-gradient-to-br from-primary/[0.04] via-transparent to-transparent p-[1.5px] shadow-[0_2px_12px_hsl(148,20%,9%,0.02)] row-span-2">
          <div className="rounded-[calc(1.25rem-0.375rem)] bg-background p-6 shadow-[inset_0_1px_1px_rgba(255,255,255,0.5)]">
            <h2 className="font-display text-xl font-semibold tracking-[-0.025em]">Leads por nicho</h2>
            <p className="mt-1 text-sm text-foreground/35">Dónde se concentra la oportunidad</p>
            {niches.length === 0 ? (
              <div className="mt-6 flex min-h-28 items-center justify-center rounded-[1rem] border border-dashed border-border/70 px-6 text-center text-sm text-foreground/25">Aún no hay datos por nicho.</div>
            ) : (
              <ul className="mt-6 space-y-4">
                {niches.map((row) => (
                  <li key={row.niche}>
                    <div className="mb-2 flex items-baseline justify-between gap-4 text-sm">
                      <span className="truncate font-medium capitalize">{row.niche.replace(/_/g, " ")}</span>
                      <span className="flex-shrink-0 tabular-nums text-foreground/40 text-xs">
                        {number.format(row.count)}
                        {nicheTotal > 0 ? <span className="ml-1.5 text-foreground/20">{Math.round((row.count / nicheTotal) * 100)}%</span> : null}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary/70 shadow-[0_0_4px_hsla(151,42%,28%,0.12)] transition-all duration-1000 ease-[cubic-bezier(0.32,0.72,0,1)]" style={{ width: `${Math.max(2, Math.round((row.count / maxNiche) * 100))}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Tasks */}
        <div className="overflow-hidden rounded-[1.25rem] bg-gradient-to-br from-primary/[0.04] via-transparent to-transparent p-[1.5px] shadow-[0_2px_12px_rgba(148,20%,9%,0.02)]">
          <div className="overflow-hidden rounded-[calc(1.25rem-0.375rem)] bg-background shadow-[inset_0_1px_1px_rgba(255,255,255,0.5)]">
            <div className="flex items-center justify-between gap-4 border-b border-border/70 px-6 py-5">
              <div>
                <h2 className="font-display text-xl font-semibold tracking-[-0.025em]">Tareas recientes</h2>
                <p className="mt-1 text-sm text-foreground/35">{number.format(totals.completed)} finalizadas en total</p>
              </div>
              <Link href="/campaigns" className="group flex min-h-10 items-center gap-2 rounded-2xl px-4 text-sm font-medium text-foreground/50 transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-foreground/[0.04]">
                Ver todas
                <span className="grid h-5 w-5 place-items-center"><ArrowRight className="h-3.5 w-3.5" strokeWidth={1.3} /></span>
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="text-left text-[11px] tracking-[0.08em] text-foreground/30">
                  <tr className="border-b border-border/50">
                    <th className="px-6 py-3 font-semibold">NICHO</th>
                    <th className="px-6 py-3 font-semibold">UBICACIÓN</th>
                    <th className="px-6 py-3 font-semibold">ESTADO</th>
                    <th className="px-6 py-3 text-right font-semibold">LEADS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {tasks.length === 0 && (
                    <tr><td colSpan={4} className="px-6 py-14 text-center text-foreground/25">No hay tareas todavía.</td></tr>
                  )}
                  {tasks.map((task) => {
                    const state = STATUS[task.status] ?? { label: task.status, dot: "bg-slate-400", text: "text-slate-600" };
                    return (
                      <tr key={task.id} className="transition-colors duration-200 hover:bg-muted/[0.3]">
                        <td className="px-6 py-3.5 font-medium capitalize">
                          {task.keyword.replace(/_/g, " ")}
                          {task.createdAt ? (
                            <span className="mt-0.5 block text-xs font-normal text-foreground/25">
                              {new Date(task.createdAt).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" })}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-6 py-3.5 text-foreground/40">{task.location ?? "—"}</td>
                        <td className="px-6 py-3.5">
                          <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${state.text}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${state.dot}`} /> {state.label}
                          </span>
                        </td>
                        <td className="px-6 py-3.5 text-right tabular-nums">
                          {task.leads != null ? (
                            <Link href={`/leads?task=${task.id}`} className="font-medium text-primary/70 transition-colors hover:text-primary hover:underline">{number.format(task.leads)}</Link>
                          ) : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}