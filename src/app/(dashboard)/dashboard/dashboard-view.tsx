import Link from "next/link";
import { AlertTriangle, ArrowRight, ArrowUpRight, Clock3, Mail, Phone } from "lucide-react";
import type { OutreachReadiness } from "@/lib/outreach/readiness";
import { CountryIndexMap, type CountryStat } from "./country-map";

const number = new Intl.NumberFormat("es-MX");
const pct = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 0 });

export interface DashboardData {
  totals: { total: number; today: number; completed: number; running: number; failed: number; stuck: number; zeroMarkets: number };
  goal: number;
  yesterday: number;
  countries: CountryStat[];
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

/* ---------------------------------- KPI ---------------------------------- */

function Kpi({
  label,
  value,
  suffix,
  hint,
  accent,
}: {
  label: string;
  value: string;
  suffix?: string;
  hint: React.ReactNode;
  accent: string;
}) {
  return (
    <div className="px-5 py-5 sm:px-7">
      <p className="text-[10px] font-semibold tracking-[0.16em] text-foreground/40 uppercase">{label}</p>
      <div className="mt-3 flex items-baseline gap-2">
        <p className="font-mono text-[2rem] font-semibold leading-none tabular-nums tracking-tight">{value}</p>
        {suffix ? <p className="text-sm text-foreground/35">{suffix}</p> : null}
      </div>
      <span className={`mt-3 block h-1 w-8 rounded-full ${accent}`} />
      <div className="mt-3 text-xs leading-5 text-foreground/45">{hint}</div>
    </div>
  );
}

/* ------------------------------- Wave chart ------------------------------ */

function smoothPath(points: Array<{ x: number; y: number }>) {
  if (points.length < 2) return "";
  return points.reduce((acc, p, i, arr) => {
    if (i === 0) return `M${p.x.toFixed(2)},${p.y.toFixed(2)}`;
    const prev = arr[i - 1];
    const prevPrev = arr[i - 2] ?? prev;
    const next = arr[i + 1] ?? p;
    const c1x = prev.x + (p.x - prevPrev.x) / 6;
    const c1y = prev.y + (p.y - prevPrev.y) / 6;
    const c2x = p.x - (next.x - prev.x) / 6;
    const c2y = p.y - (next.y - prev.y) / 6;
    return `${acc} C${c1x.toFixed(2)},${c1y.toFixed(2)} ${c2x.toFixed(2)},${c2y.toFixed(2)} ${p.x.toFixed(2)},${p.y.toFixed(2)}`;
  }, "");
}

function WaveChart({ days, goal }: { days: DashboardData["days"]; goal: number }) {
  const W = 720;
  const H = 230;
  const padX = 14;
  const padY = 26;
  const padL = 14;
  const plotW = W - padX - padL;
  const plotH = H - padY - 22;
  const max = Math.max(goal, ...days.map((d) => d.count), 1) * 1.08;
  const best = days.reduce<{ label: string; count: number } | null>(
    (acc, d) => (!acc || d.count > acc.count ? { label: d.label, count: d.count } : acc),
    null,
  );

  const pts = days.map((d, i) => ({
    x: padL + (i / Math.max(1, days.length - 1)) * plotW,
    y: padY + plotH - (d.count / max) * plotH,
    ...d,
  }));
  const line = smoothPath(pts);
  const area = `${line} L${padL + plotW},${padY + plotH} L${padL},${padY + plotH} Z`;
  const goalY = padY + plotH - (goal / max) * plotH;
  const last = pts[pts.length - 1];
  const showLabels = pts.length <= 8;

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Captura diaria de los últimos 7 días comparada con la meta diaria">
        <defs>
          <linearGradient id="capture-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8fcb6a" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#8fcb6a" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Meta diaria */}
        {goalY > padY && (
          <line x1={padL} y1={goalY} x2={padL + plotW} y2={goalY} stroke="rgba(255,255,255,0.22)" strokeDasharray="3 5" strokeWidth="0.8" vectorEffect="non-scaling-stroke" />
        )}
        <text x={padL} y={goalY - 7} fill="rgba(255,255,255,0.4)" fontSize="9.5" fontFamily="ui-monospace, monospace" fontWeight="600">
          META {number.format(goal)}
        </text>

        <path d={area} fill="url(#capture-fill)" />
        <path d={line} fill="none" stroke="#8fcb6a" strokeWidth="1.6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />

        {pts.map((p) => (
          <circle key={p.day} cx={p.x} cy={p.y} r={p.day === last.day ? 3.2 : 1.7} fill="#dce9c9" vectorEffect="non-scaling-stroke" />
        ))}

        {/* Etiquetas de día */}
        {showLabels &&
          pts.map((p, i) => {
            const skip = i % 2 === 1 && pts.length > 4 ? true : false;
            return skip ? null : (
              <g key={`l${p.day}`}>
                <text x={p.x} y={H - 6} textAnchor="middle" fill="rgba(255,255,255,0.28)" fontSize="9" fontFamily="ui-monospace, monospace">
                  {p.label.split(" ")[0]}
                </text>
                <text x={p.x} y={p.y - 8} textAnchor="middle" fill="rgba(255,255,255,0.5)" fontSize="9" fontFamily="ui-monospace, monospace" fontWeight="600">
                  {number.format(p.count)}
                </text>
              </g>
            );
          })}

        {best && (
          <text x={padL + plotW} y={H - 26} textAnchor="end" fill="rgba(255,255,255,0.32)" fontSize="10" fontFamily="ui-monospace, monospace">
            pico {number.format(best.count)} · {best.label.split(" ")[0]}
          </text>
        )}
      </svg>
    </div>
  );
}

/* ------------------------------ Page body ------------------------------- */

export function DashboardView({ totals, goal, yesterday, countries, niches, days, tasks, readiness }: DashboardData) {
  const goalPercent = Math.min(100, Math.round((totals.today / goal) * 100));
  const maxNiche = Math.max(1, ...niches.map((n) => n.count));
  const nicheTotal = niches.reduce((sum, n) => sum + n.count, 0);
  const totalWeek = days.reduce((s, d) => s + d.count, 0);
  const avgDay = days.length ? Math.round(totalWeek / days.length) : 0;
  const deltaYesterday = yesterday > 0 ? Math.round(((totals.today - yesterday) / yesterday) * 100) : null;
  const callReady = readiness.call.ready;
  const emailReady = readiness.email.ready;
  const callBlocked = readiness.call.blockers.length ? readiness.call.blockers.reduce((s, b) => s + b.count, 0) : 0;
  const emailBlocked = readiness.email.blockers.length ? readiness.email.blockers.reduce((s, b) => s + b.count, 0) : 0;
  const callPct = callReady + callBlocked > 0 ? Math.round((callReady / (callReady + callBlocked)) * 100) : 0;
  const emailPct = emailReady + emailBlocked > 0 ? Math.round((emailReady / (emailReady + emailBlocked)) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="grid gap-6 lg:grid-cols-[1fr_auto]" style={{ animationDelay: "0ms" }}>
        <div className="animate-reveal-up">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/[0.08] bg-primary/[0.03] px-4 py-1.5 text-[10px] font-semibold tracking-[0.16em] text-primary/80">
            <span className="h-1.5 w-1.5 rounded-full bg-primary/60" />
            CENTRO DE OPERACIONES
          </div>
          <h1 className="max-w-3xl font-display text-4xl font-semibold leading-none tracking-[-0.055em] sm:text-5xl">
            El campo, en una sola vista.
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-6 text-foreground/45">
            {new Date().toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" })} · {number.format(totals.total)} leads en la base de datos.
          </p>
        </div>
        <Link
          href="/campaigns"
          className="animate-reveal-up group inline-flex min-h-12 items-center gap-2.5 self-start rounded-2xl bg-foreground px-6 text-sm font-semibold text-[#f3f4ed] transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] hover:-translate-y-[2px] hover:shadow-2xl hover:shadow-foreground/15 active:translate-y-0 active:scale-[0.98]"
          style={{ animationDelay: "100ms" }}
        >
          Nueva búsqueda
          <span className="grid h-6 w-6 place-items-center rounded-full bg-white/[0.12] transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-0.5 group-hover:scale-110">
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.4} />
          </span>
        </Link>
      </header>

      {/* Alerta */}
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

      {/* KPI strip */}
      <section className="animate-reveal-up rounded-[1.25rem] bg-gradient-to-br from-primary/[0.04] via-primary/[0.02] to-transparent p-[1.5px] shadow-[0_2px_12px_hsl(148,20%,9%,0.03)]" style={{ animationDelay: "200ms" }}>
        <div className="grid rounded-[calc(1.25rem-0.375rem)] bg-background shadow-[inset_0_1px_1px_rgba(255,255,255,0.5)] sm:grid-cols-2 xl:grid-cols-4">
          <div className="border-b border-border/60 sm:border-r xl:border-b-0">
            <Kpi
              label="Captura hoy"
              value={number.format(totals.today)}
              suffix={`de ${number.format(goal)}`}
              accent="bg-[#8fcb6a]"
              hint={
                deltaYesterday === null ? (
                  <>{goalPercent}% de la meta diaria hoy</>
                ) : (
                  <span className="inline-flex flex-wrap items-center gap-2">
                    <span className={`font-mono font-semibold tabular-nums ${deltaYesterday >= 0 ? "text-emerald-700" : "text-red-600"}`}>
                      {deltaYesterday >= 0 ? "▲" : "▼"} {pct.format(Math.abs(deltaYesterday))}%
                    </span>
                    <span>vs. ayer · {goalPercent}% de la meta</span>
                  </span>
                )
              }
            />
          </div>
          <div className="border-b border-border/60 xl:border-b-0 xl:border-r">
            <Kpi
              label="Base de datos"
              value={number.format(totals.total)}
              accent="bg-primary"
              hint={
                <span>
                  <span className="font-mono font-semibold tabular-nums text-foreground/70">{number.format(totalWeek)}</span> en los últimos 7 días
                  {totals.running > 0 ? (
                    <> · <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" />{totals.running} en cola</span></>
                  ) : null}
                </span>
              }
            />
          </div>
          <div className="border-b border-border/60 sm:border-b-0 xl:border-r">
            <Kpi
              label="Listos para llamada"
              value={number.format(callReady)}
              accent="bg-emerald-500"
              hint={
                <Link href="/exports" className="inline-flex items-center gap-1 font-semibold text-foreground underline-offset-4 hover:underline">
                  {callBlocked > 0 ? <>{number.format(callBlocked)} bloqueados · preparar export</> : "Sin bloqueadores"}
                  <ArrowRight className="h-3 w-3" />
                </Link>
              }
            />
          </div>
          <div>
            <Kpi
              label="Listos para email en frío"
              value={number.format(emailReady)}
              accent="bg-amber-500"
              hint={
                emailBlocked > 0 ? <>{number.format(emailBlocked)} registros sin email verificado</> : <>Sin bloqueadores en la cola</>
              }
            />
          </div>
        </div>
      </section>

      {/* Mapa mundial + índice */}
      <section className="animate-reveal-up overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-white/[0.06] via-transparent to-white/[0.02] p-[2px] shadow-[0_2px_16px_rgba(0,0,0,0.2)]" style={{ animationDelay: "300ms" }}>
        <div className="overflow-hidden rounded-[calc(1.75rem-0.375rem)] bg-[#0e1914] shadow-[inset_0_1px_2px_rgba(255,255,255,0.04)]">
          <div className="flex items-center justify-between gap-4 px-6 pt-6 sm:px-7">
            <div>
              <h2 className="font-display text-xl font-semibold tracking-[-0.025em] text-white">Cobertura mundial</h2>
              <p className="mt-1 text-[11px] text-white/[0.35]">Índice compuesto por volumen, contactabilidad y email de cada mercado.</p>
            </div>
            <span className="hidden items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 font-mono text-[11px] text-white/[0.45] sm:inline-flex">
              {days.length} días · en vivo
            </span>
          </div>
          <div className="mt-4">
            <CountryIndexMap countries={countries} />
          </div>
        </div>
      </section>

      {/* Captura semanal + pipeline */}
      <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="animate-reveal-up overflow-hidden rounded-[1.25rem] bg-gradient-to-br from-primary/[0.04] via-primary/[0.02] to-transparent p-[1.5px] shadow-[0_2px_12px_hsl(148,20%,9%,0.02)]" style={{ animationDelay: "400ms" }}>
          <div className="rounded-[calc(1.25rem-0.375rem)] bg-background p-6 shadow-[inset_0_1px_1px_rgba(255,255,255,0.5)]">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-semibold tracking-[-0.025em]">Últimos 7 días</h2>
                <p className="mt-1 text-sm text-foreground/45">Ritmo de captura contra la meta diaria</p>
              </div>
              <div className="flex gap-6 text-right text-[11px] leading-5 text-foreground/45">
                <div>
                  <p className="font-mono text-sm font-semibold tabular-nums text-foreground/80">{number.format(totalWeek)}</p>
                  <p className="text-[10px] uppercase tracking-[0.1em]">total</p>
                </div>
                <div>
                  <p className="font-mono text-sm font-semibold tabular-nums text-foreground/80">{number.format(avgDay)}</p>
                  <p className="text-[10px] uppercase tracking-[0.1em]">promedio/día</p>
                </div>
              </div>
            </div>
            <div className="mt-4">
              <WaveChart days={days} goal={goal} />
            </div>
          </div>
        </div>

        {/* Pipeline */}
        <div className="animate-reveal-up grid gap-4" style={{ animationDelay: "450ms" }}>
          <div className="rounded-[1.25rem] bg-gradient-to-br from-primary/[0.05] via-primary/[0.02] to-transparent p-[1.5px] shadow-[0_2px_12px_hsl(148,20%,9%,0.03)]">
            <div className="flex h-full flex-col rounded-[calc(1.25rem-0.375rem)] bg-background p-6 shadow-[inset_0_1px_1px_rgba(255,255,255,0.5)]">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-foreground/55">Listos para llamada</p>
                <span className="grid h-9 w-9 place-items-center rounded-[0.8rem] bg-emerald-50 text-emerald-700"><Phone className="h-4 w-4" strokeWidth={1.3} /></span>
              </div>
              <div className="mt-4 flex items-baseline gap-2">
                <p className="font-mono text-4xl font-semibold tabular-nums tracking-tight">{number.format(callReady)}</p>
                <p className="text-sm text-foreground/35">listos</p>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.max(1.5, callPct)}%` }} />
              </div>
              <Link href="/exports" className="group mt-auto inline-flex items-center gap-2 pt-5 text-xs font-semibold text-primary/70 transition-colors hover:text-foreground">
                Preparar export de llamadas
                <span className="grid h-5 w-5 place-items-center rounded-full bg-primary/[0.06] transition-all duration-300 group-hover:translate-x-0.5"><ArrowRight className="h-3 w-3" strokeWidth={1.3} /></span>
              </Link>
            </div>
          </div>

          <div className="rounded-[1.25rem] bg-gradient-to-br from-primary/[0.05] via-primary/[0.02] to-transparent p-[1.5px] shadow-[0_2px_12px_hsl(148,20%,9%,0.03)]">
            <div className="flex h-full flex-col rounded-[calc(1.25rem-0.375rem)] bg-background p-6 shadow-[inset_0_1px_1px_rgba(255,255,255,0.5)]">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-foreground/55">Cold email</p>
                <span className="grid h-9 w-9 place-items-center rounded-[0.8rem] bg-amber-50 text-amber-700"><Mail className="h-4 w-4" strokeWidth={1.3} /></span>
              </div>
              <div className="mt-4 flex items-baseline gap-2">
                <p className="font-mono text-4xl font-semibold tabular-nums tracking-tight">{number.format(emailReady)}</p>
                <p className="text-sm text-foreground/35">con email</p>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.max(1.5, emailPct)}%` }} />
              </div>
              <p className="mt-auto pt-5 text-xs leading-5 text-foreground/35">
                {emailBlocked > 0 ? <>{number.format(emailBlocked)} registros esperan enriquecimiento de email.</> : "Sin bloqueadores en la cola."}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Bento: nichos + tareas */}
      <div className="dashboard-bento animate-reveal-up" style={{ animationDelay: "500ms" }}>
        <div className="row-span-2 rounded-[1.25rem] bg-gradient-to-br from-primary/[0.04] via-transparent to-transparent p-[1.5px] shadow-[0_2px_12px_hsl(148,20%,9%,0.02)]">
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
                      <span className="flex-shrink-0 text-xs tabular-nums text-foreground/40">
                        {number.format(row.count)}
                        {nicheTotal > 0 ? <span className="ml-1.5 text-foreground/25">{Math.round((row.count / nicheTotal) * 100)}%</span> : null}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary/70 transition-all duration-1000 ease-[cubic-bezier(0.32,0.72,0,1)]" style={{ width: `${Math.max(2, Math.round((row.count / maxNiche) * 100))}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="overflow-hidden rounded-[1.25rem] bg-gradient-to-br from-primary/[0.04] via-transparent to-transparent p-[1.5px] shadow-[0_2px_12px_hsl(148,20%,9%,0.02)]">
          <div className="overflow-hidden rounded-[calc(1.25rem-0.375rem)] bg-background shadow-[inset_0_1px_1px_rgba(255,255,255,0.5)]">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/70 px-6 py-5">
              <div>
                <h2 className="font-display text-xl font-semibold tracking-[-0.025em]">Tareas recientes</h2>
                <p className="mt-1 text-sm text-foreground/35">{number.format(totals.completed)} búsquedas finalizadas</p>
              </div>
              <Link href="/campaigns" className="group flex min-h-10 items-center gap-2 rounded-2xl px-4 text-sm font-medium text-foreground/50 transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-foreground/[0.04]">
                Ver todas
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.3} />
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