import { AlertTriangle, ArrowUpRight, CheckCircle2, Flame, Gauge } from "lucide-react";
import type { LeadPriority } from "@/lib/lead-enrichment";

/**
 * Escala de severidad: solo el nivel crítico usa color sólido. El resto queda
 * en tonos suaves para que una lista larga siga siendo legible.
 */
const PRIORITY = {
  critical: {
    label: "Crítico · contactar hoy",
    icon: Flame,
    shell: "border-danger bg-danger text-white",
    track: "bg-white/25",
    fill: "bg-white",
    divider: "border-white/25",
  },
  high: {
    label: "Alto",
    icon: ArrowUpRight,
    shell: "border-warning/40 bg-warning-soft text-warning-foreground",
    track: "bg-warning/20",
    fill: "bg-warning",
    divider: "border-warning/25",
  },
  medium: {
    label: "Medio",
    icon: AlertTriangle,
    shell: "border-primary/25 bg-primary-soft text-primary",
    track: "bg-primary/15",
    fill: "bg-primary",
    divider: "border-primary/20",
  },
  low: {
    label: "Bajo",
    icon: CheckCircle2,
    shell: "border-border bg-muted text-muted-foreground",
    track: "bg-border-strong/50",
    fill: "bg-muted-foreground",
    divider: "border-border-strong",
  },
} satisfies Record<
  LeadPriority,
  { label: string; icon: typeof Flame; shell: string; track: string; fill: string; divider: string }
>;

export function LeadScoreBadge({
  score,
  priority,
  signals = [],
  recommendedService,
  compact = false,
}: {
  score: number;
  priority: LeadPriority;
  signals?: string[];
  recommendedService?: string | null;
  compact?: boolean;
}) {
  const config = PRIORITY[priority] ?? PRIORITY.low;
  const Icon = config.icon;
  const safeScore = Math.max(0, Math.min(100, Math.round(score)));

  if (compact) {
    return (
      <div
        className={`min-w-[8rem] rounded-lg border px-2.5 py-2 ${config.shell}`}
        aria-label={`Pain score ${safeScore} de 100, prioridad ${config.label}`}
      >
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-base font-bold tabular-nums">
            {safeScore}<span className="text-2xs opacity-60">/100</span>
          </span>
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        </div>
        <p className="mt-0.5 text-2xs font-semibold uppercase tracking-[0.06em]">{config.label}</p>
        <div className={`mt-2 h-1 overflow-hidden rounded-full ${config.track}`}>
          <div className={`h-full rounded-full ${config.fill}`} style={{ width: `${safeScore}%` }} />
        </div>
      </div>
    );
  }

  return (
    <section className={`rounded-2xl border p-5 ${config.shell}`} aria-labelledby="pain-score-title">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p id="pain-score-title" className="flex items-center gap-2 text-2xs font-bold uppercase tracking-[0.1em]">
            <Icon className="h-4 w-4" aria-hidden="true" /> {config.label}
          </p>
          <p className="mt-2 font-mono text-4xl font-bold tabular-nums">
            {safeScore}<span className="text-sm opacity-60">/100</span>
          </p>
        </div>
        <Gauge className="h-6 w-6 opacity-70" aria-hidden="true" />
      </div>
      <div className={`mt-4 h-1.5 overflow-hidden rounded-full ${config.track}`} aria-hidden="true">
        <div className={`h-full rounded-full ${config.fill}`} style={{ width: `${safeScore}%` }} />
      </div>
      {signals.length > 0 && (
        <ul className="mt-4 space-y-1.5 text-sm">
          {signals.slice(0, 4).map((signal) => (
            <li key={signal} className="flex gap-2"><span aria-hidden="true">•</span><span>{signal}</span></li>
          ))}
        </ul>
      )}
      {recommendedService && (
        <p className={`mt-4 border-t pt-3 text-sm ${config.divider}`}>
          <span className="font-semibold">Servicio recomendado:</span> {recommendedService}
        </p>
      )}
    </section>
  );
}
