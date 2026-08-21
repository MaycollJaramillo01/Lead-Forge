import Link from "next/link";
import { AlertTriangle, ArrowRight, Clock3, Mail, Phone, Plus, Search, Send, UsersRound } from "lucide-react";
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

const STATUS: Record<string, { label: string; dot: string; text: string }> = {
  completed: { label: "Completado", dot: "bg-success", text: "text-success-foreground" },
  running: { label: "Ejecutando", dot: "bg-warning", text: "text-warning-foreground" },
  queued: { label: "En cola", dot: "bg-muted-foreground", text: "text-muted-foreground" },
  error: { label: "Error", dot: "bg-danger", text: "text-danger-foreground" },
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
    <div className="px-5 py-5">
      <div className="flex items-center gap-2">
        <span className={`h-2.5 w-0.5 rounded-full ${accent}`} />
        <p className="eyebrow-muted">{label}</p>
      </div>
      <div className="mt-3 flex items-baseline gap-2">
        <p className="metric">{value}</p>
        {suffix ? <p className="text-sm text-muted-foreground">{suffix}</p> : null}
      </div>
      <div className="mt-2 text-xs leading-5 text-muted-foreground">{hint}</div>
    </div>
  );
}

/**
 * Tarjeta de canal: además del total, muestra los dos bloqueadores más grandes
 * y entra a /exports. Un "0 listos" sin explicación obliga a adivinar; el
 * desglose viene de la misma getOutreachReadiness que alimenta esa página.
 */
// Tailwind purga lo que no puede ver como literal: `bg-${tone}-soft` no
// sobrevive al build, así que las clases van completas acá.
const LANE_TONES = {
  success: { chip: "bg-success-soft text-success-foreground", bar: "bg-success" },
  warning: { chip: "bg-warning-soft text-warning-foreground", bar: "bg-warning" },
} as const;

function LaneCard({
  title,
  unit,
  value,
  percent,
  blockers,
  icon: Icon,
  tone,
  cta,
}: {
  title: string;
  unit: string;
  value: number;
  percent: number;
  blockers: OutreachReadiness["call"]["blockers"];
  icon: typeof Phone;
  tone: keyof typeof LANE_TONES;
  cta: string;
}) {
  const toneClass = LANE_TONES[tone];
  const top = [...blockers].sort((a, b) => b.count - a.count).filter((b) => b.count > 0).slice(0, 2);
  return (
    <Link
      href="/exports"
      className="card group flex flex-col p-5 transition-colors duration-fast hover:border-primary/40 sm:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-muted-foreground">{title}</p>
        <span className={`grid h-9 w-9 place-items-center rounded-lg ${toneClass.chip}`}>
          <Icon className="h-4 w-4" strokeWidth={1.6} />
        </span>
      </div>
      <div className="mt-4 flex items-baseline gap-2">
        <p className="font-mono text-[2.25rem] font-semibold leading-none tabular-nums tracking-tight">{number.format(value)}</p>
        <p className="text-sm text-muted-foreground">{unit}</p>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className={`h-full rounded-full ${toneClass.bar}`} style={{ width: `${Math.max(1.5, percent)}%` }} />
      </div>
      {top.length ? (
        <dl className="mt-4 space-y-1.5 text-xs">
          {top.map((blocker) => (
            <div key={blocker.label} className="flex items-baseline justify-between gap-3">
              <dt className="truncate text-muted-foreground">{blocker.label}</dt>
              <dd className="font-mono font-semibold tabular-nums">{number.format(blocker.count)}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-4 text-xs text-muted-foreground">Sin bloqueadores en la cola.</p>
      )}
      <span className="mt-auto inline-flex items-center gap-1.5 pt-5 text-xs font-semibold text-primary group-hover:underline">
        {cta}
        <ArrowRight className="h-3.5 w-3.5 transition-transform duration-medium ease-out-expo group-hover:translate-x-0.5" strokeWidth={1.8} />
      </span>
    </Link>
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
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Captura diaria de los últimos 7 días comparada con la meta diaria">
      <defs>
        <linearGradient id="capture-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.18" />
          <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Meta diaria */}
      {goalY > padY && (
        <line x1={padL} y1={goalY} x2={padL + plotW} y2={goalY} stroke="hsl(var(--border-strong))" strokeDasharray="3 5" strokeWidth="0.8" vectorEffect="non-scaling-stroke" />
      )}
      <text x={padL} y={goalY - 7} fill="hsl(var(--muted-foreground))" fontSize="9.5" fontFamily="var(--font-mono), monospace" fontWeight="600">
        META {number.format(goal)}
      </text>

      <path d={area} fill="url(#capture-fill)" />
      <path d={line} fill="none" stroke="hsl(var(--primary))" strokeWidth="1.8" strokeLinecap="round" vectorEffect="non-scaling-stroke" />

      {pts.map((p) => (
        <circle key={p.day} cx={p.x} cy={p.y} r={p.day === last.day ? 3.4 : 1.8} fill="hsl(var(--primary))" vectorEffect="non-scaling-stroke" />
      ))}

      {showLabels &&
        pts.map((p, i) => {
          const skip = i % 2 === 1 && pts.length > 4;
          return skip ? null : (
            <g key={`l${p.day}`}>
              <text x={p.x} y={H - 6} textAnchor="middle" fill="hsl(var(--muted-foreground))" fontSize="9" fontFamily="var(--font-mono), monospace">
                {p.label.split(" ")[0]}
              </text>
              <text x={p.x} y={p.y - 9} textAnchor="middle" fill="hsl(var(--foreground))" fontSize="9" fontFamily="var(--font-mono), monospace" fontWeight="600">
                {number.format(p.count)}
              </text>
            </g>
          );
        })}

      {best && (
        <text x={padL + plotW} y={H - 26} textAnchor="end" fill="hsl(var(--muted-foreground))" fontSize="10" fontFamily="var(--font-mono), monospace">
          pico {number.format(best.count)} · {best.label.split(" ")[0]}
        </text>
      )}
    </svg>
  );
}

/* ------------------------------ Page body ------------------------------- */

export function DashboardView({ totals, goal, yesterday, cities, niches, days, tasks, readiness }: DashboardData) {
  const goalPercent = Math.min(100, Math.round((totals.today / goal) * 100));
  const maxNiche = Math.max(1, ...niches.map((n) => n.count));
  const nicheTotal = niches.reduce((sum, n) => sum + n.count, 0);
  const totalWeek = days.reduce((s, d) => s + d.count, 0);
  const avgDay = days.length ? Math.round(totalWeek / days.length) : 0;
  const deltaYesterday = yesterday > 0 ? Math.round(((totals.today - yesterday) / yesterday) * 100) : null;
  const callReady = readiness.call.ready;
  const emailReady = readiness.email.ready;
  const callBlocked = readiness.call.blockers.reduce((s, b) => s + b.count, 0);
  const emailBlocked = readiness.email.blockers.reduce((s, b) => s + b.count, 0);
  const callPct = callReady + callBlocked > 0 ? Math.round((callReady / (callReady + callBlocked)) * 100) : 0;
  const emailPct = emailReady + emailBlocked > 0 ? Math.round((emailReady / (emailReady + emailBlocked)) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <header className="flex flex-wrap items-end justify-between gap-4 animate-reveal-up">
        <div>
          <p className="eyebrow">Inicio</p>
          <h1 className="page-title mt-2">Qué necesita atención hoy.</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {new Date().toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" })} · {number.format(totals.total)} leads en la base de datos.
          </p>
        </div>
        <Link href="/campaigns" className="btn-primary">
          <Plus className="h-4 w-4" strokeWidth={2} />
          Nueva búsqueda
        </Link>
      </header>

      {/* Alerta */}
      {totals.stuck > 0 || totals.failed > 0 || totals.zeroMarkets > 0 ? (
        <div className="alert-warning animate-reveal-up">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.6} />
          <p>
            {totals.stuck > 0 ? <><strong className="font-semibold">{totals.stuck}</strong> {totals.stuck === 1 ? "tarea atascada" : "tareas atascadas"}. </> : null}
            {totals.failed > 0 ? <><strong className="font-semibold">{totals.failed}</strong> con error en 24 h. </> : null}
            {totals.zeroMarkets > 0 ? <><strong className="font-semibold">{totals.zeroMarkets}</strong> {totals.zeroMarkets === 1 ? "mercado que antes producía devolvió" : "mercados que antes producían devolvieron"} cero en 24 h. </> : null}
            El reconciliador reencola lo atascado; si persiste, revisá la cola en segundo plano.
          </p>
        </div>
      ) : null}

      {/* El flujo principal se mantiene visible antes de las métricas: una
          persona nueva entiende qué hacer sin interpretar todo el dashboard. */}
      <section className="grid gap-3 sm:grid-cols-3" aria-label="Flujo principal">
        {[
          {
            step: "01",
            label: "Descubrir",
            description: "Busca negocios por país, mercado o nicho.",
            status: totals.running > 0 ? `${number.format(totals.running)} en progreso` : "Crear búsqueda",
            href: "/campaigns",
            icon: Search,
          },
          {
            step: "02",
            label: "Priorizar",
            description: "Filtra la base y elige las mejores oportunidades.",
            status: `${number.format(totals.total)} leads disponibles`,
            href: "/leads",
            icon: UsersRound,
          },
          {
            step: "03",
            label: "Activar",
            description: "Completa contactos y prepara la campaña.",
            status: `${number.format(callReady + emailReady)} contactos listos`,
            href: "/exports",
            icon: Send,
          },
        ].map((action) => (
          <Link key={action.step} href={action.href} className="card group flex min-h-40 flex-col p-5 transition-all duration-fast hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md">
            <div className="flex items-start justify-between gap-3">
              <span className="font-mono text-2xs font-semibold text-primary">{action.step}</span>
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary-soft text-primary">
                <action.icon className="h-4 w-4" strokeWidth={1.8} />
              </span>
            </div>
            <h2 className="mt-3 font-display text-lg tracking-[-0.02em]">{action.label}</h2>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">{action.description}</p>
            <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-xs font-semibold text-primary">
              {action.status}<ArrowRight className="h-3.5 w-3.5 transition-transform duration-medium group-hover:translate-x-0.5" strokeWidth={1.8} />
            </span>
          </Link>
        ))}
      </section>

      {/* Franja de KPI */}
      <section className="card grid animate-reveal-up divide-y divide-border sm:grid-cols-2 sm:divide-x xl:grid-cols-4">
        <Kpi
          label="Captura hoy"
          value={number.format(totals.today)}
          suffix={`de ${number.format(goal)}`}
          accent="bg-primary"
          hint={
            deltaYesterday === null ? (
              <>{goalPercent}% de la meta diaria hoy</>
            ) : (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <span className={`font-mono font-semibold tabular-nums ${deltaYesterday >= 0 ? "text-success" : "text-danger"}`}>
                  {deltaYesterday >= 0 ? "▲" : "▼"} {pct.format(Math.abs(deltaYesterday))}%
                </span>
                <span>vs. ayer · {goalPercent}% de la meta</span>
              </span>
            )
          }
        />
        <Kpi
          label="Base de datos"
          value={number.format(totals.total)}
          accent="bg-accent"
          hint={
            <span>
              <span className="font-mono font-semibold tabular-nums text-foreground">{number.format(totalWeek)}</span> en los últimos 7 días
              {totals.running > 0 ? (
                <> · <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" />{totals.running} en cola</span></>
              ) : null}
            </span>
          }
        />
        <Kpi
          label="Listos para llamada"
          value={number.format(callReady)}
          accent="bg-success"
          hint={
            <Link href="/exports" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
              {callBlocked > 0 ? <>{number.format(callBlocked)} bloqueados · preparar export</> : "Sin bloqueadores"}
              <ArrowRight className="h-3 w-3" />
            </Link>
          }
        />
        <Kpi
          label="Listos para email"
          value={number.format(emailReady)}
          accent="bg-warning"
          hint={
            <Link href="/exports" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
              {emailBlocked > 0 ? <>{number.format(emailBlocked)} sin email verificado · ver detalle</> : "Sin bloqueadores"}
              <ArrowRight className="h-3 w-3" />
            </Link>
          }
        />
      </section>

      {/* Mapa mundial por ciudades */}
      <section className="card-ink animate-reveal-up overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 pt-5 sm:px-6">
          <div>
            <h2 className="section-title">Cobertura por ciudad</h2>
            <p className="mt-1 text-2xs text-ink-muted">
              {cities.length} ciudades con leads geolocalizados. Clústeres = volumen; click para expandir.
            </p>
          </div>
        </div>
        <div className="mt-4 px-4 pb-4 sm:px-5 sm:pb-5">
          <CityMap cities={cities} />
        </div>
      </section>

      {/* Captura semanal + pipeline */}
      <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="card animate-reveal-up p-5 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <Link href="/stats" className="group">
              <h2 className="section-title inline-flex items-center gap-1.5">
                Últimos 7 días
                <ArrowRight className="h-3.5 w-3.5 text-primary transition-transform duration-medium ease-out-expo group-hover:translate-x-0.5" strokeWidth={1.8} />
              </h2>
              <p className="mt-1 text-sm text-muted-foreground group-hover:text-foreground">Ritmo de captura contra la meta diaria · ver 30 días y salud de tareas</p>
            </Link>
            <div className="flex gap-6 text-right">
              <div>
                <p className="font-mono text-sm font-semibold tabular-nums">{number.format(totalWeek)}</p>
                <p className="text-2xs uppercase tracking-[0.1em] text-muted-foreground">total</p>
              </div>
              <div>
                <p className="font-mono text-sm font-semibold tabular-nums">{number.format(avgDay)}</p>
                <p className="text-2xs uppercase tracking-[0.1em] text-muted-foreground">promedio/día</p>
              </div>
            </div>
          </div>
          <div className="mt-4">
            <WaveChart days={days} goal={goal} />
          </div>
        </div>

        {/* Las dos tarjetas entran a /exports, que desglosa estos mismos
            números con LaneReadinessPanel: sale de getOutreachReadiness igual
            que ellas, así que lo que se ve al entrar siempre cuadra. */}
        <div className="grid animate-reveal-up gap-4">
          <LaneCard
            title="Listos para llamada"
            unit="listos"
            value={callReady}
            percent={callPct}
            blockers={readiness.call.blockers}
            icon={Phone}
            tone="success"
            cta="Ver por qué y preparar export"
          />
          <LaneCard
            title="Cold email"
            unit="con email"
            value={emailReady}
            percent={emailPct}
            blockers={readiness.email.blockers}
            icon={Mail}
            tone="warning"
            cta="Ver bloqueadores del email"
          />
        </div>
      </section>

      {/* Bento: nichos + tareas */}
      <div className="dashboard-bento animate-reveal-up">
        <div className="card row-span-2 p-5 sm:p-6">
          <h2 className="section-title">Leads por nicho</h2>
          <p className="mt-1 text-sm text-muted-foreground">Dónde se concentra la oportunidad</p>
          {niches.length === 0 ? (
            <div className="mt-6 grid min-h-28 place-items-center rounded-xl border border-dashed border-border px-6 text-center text-sm text-muted-foreground">
              Aún no hay datos por nicho.
            </div>
          ) : (
            <ul className="mt-6 space-y-4">
              {niches.map((row) => (
                <li key={row.niche}>
                  <div className="mb-2 flex items-baseline justify-between gap-4 text-sm">
                    <span className="truncate font-medium capitalize">{row.niche.replace(/_/g, " ")}</span>
                    <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                      {number.format(row.count)}
                      {nicheTotal > 0 ? <span className="ml-1.5 opacity-60">{Math.round((row.count / nicheTotal) * 100)}%</span> : null}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-slow ease-out-expo"
                      style={{ width: `${Math.max(2, Math.round((row.count / maxNiche) * 100))}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-5 py-4 sm:px-6">
            <div>
              <h2 className="section-title">Tareas recientes</h2>
              <p className="mt-1 text-sm text-muted-foreground">{number.format(totals.completed)} búsquedas finalizadas</p>
            </div>
            <Link href="/campaigns" className="btn-ghost">
              Ver todas
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.8} />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="table-head">
                <tr>
                  <th className="px-5 py-2.5 sm:px-6">Nicho</th>
                  <th className="px-5 py-2.5">Ubicación</th>
                  <th className="px-5 py-2.5">Estado</th>
                  <th className="px-5 py-2.5 text-right sm:px-6">Leads</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {tasks.length === 0 && (
                  <tr><td colSpan={4} className="px-6 py-14 text-center text-muted-foreground">No hay tareas todavía.</td></tr>
                )}
                {tasks.map((task) => {
                  const state = STATUS[task.status] ?? { label: task.status, dot: "bg-muted-foreground", text: "text-muted-foreground" };
                  return (
                    <tr key={task.id} className="transition-colors duration-fast hover:bg-muted/40">
                      <td className="px-5 py-3 font-medium capitalize sm:px-6">
                        {task.keyword.replace(/_/g, " ")}
                        {task.createdAt ? (
                          <span className="mt-0.5 block text-2xs font-normal text-muted-foreground">
                            {new Date(task.createdAt).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" })}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-5 py-3 text-muted-foreground">{task.location ?? "—"}</td>
                      <td className="px-5 py-3">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${state.text}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${state.dot}`} /> {state.label}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums sm:px-6">
                        {task.leads != null ? (
                          <Link href={`/leads?task=${task.id}`} className="font-semibold text-primary hover:underline">{number.format(task.leads)}</Link>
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
  );
}
