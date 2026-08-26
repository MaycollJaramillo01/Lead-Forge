import { AlertOctagon, ArrowUpRight, CheckCircle2, Minus, Target } from "lucide-react";
import type { LeadPriority } from "@/lib/lead-enrichment";

const PRIORITY = {
  critical: { label: "Crítica", icon: AlertOctagon, text: "text-danger", border: "border-danger/35", fill: "bg-danger", soft: "bg-danger-soft" },
  high: { label: "Alta", icon: ArrowUpRight, text: "text-warning", border: "border-warning/35", fill: "bg-warning", soft: "bg-warning-soft" },
  medium: { label: "Media", icon: Minus, text: "text-trace", border: "border-trace/35", fill: "bg-trace", soft: "bg-trace-soft" },
  low: { label: "Baja", icon: CheckCircle2, text: "text-muted-foreground", border: "border-border-strong", fill: "bg-muted-foreground", soft: "bg-surface-2" },
} satisfies Record<LeadPriority, { label: string; icon: typeof AlertOctagon; text: string; border: string; fill: string; soft: string }>;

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
      <div className="min-w-[7.5rem]" aria-label={`Pain score ${safeScore} de 100, prioridad ${config.label}`}>
        <div className="flex items-center gap-2">
          <span className="font-mono text-base font-semibold tabular-nums text-foreground">{safeScore}</span>
          <span className={`inline-flex items-center gap-1 text-[10px] font-semibold ${config.text}`}>
            <Icon className="h-3 w-3" aria-hidden="true" /> {config.label}
          </span>
        </div>
        <div className="mt-1.5 h-1 overflow-hidden bg-surface-3" aria-hidden="true">
          <div className={`h-full ${config.fill}`} style={{ width: `${safeScore}%` }} />
        </div>
        <p className="mt-1 text-[9px] uppercase tracking-[0.04em] text-muted-foreground">Pain / 100</p>
      </div>
    );
  }

  return (
    <section className={`rounded-lg border bg-surface p-5 ${config.border}`} aria-labelledby="pain-score-title">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p id="pain-score-title" className="text-[10px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">Pain score</p>
          <div className="mt-2 flex items-baseline gap-2">
            <p className="font-mono text-4xl font-semibold tabular-nums tracking-[-0.04em]">{safeScore}</p>
            <span className="text-xs text-muted-foreground">/ 100</span>
          </div>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-1 text-xs font-semibold ${config.border} ${config.soft} ${config.text}`}>
          <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {config.label}
        </span>
      </div>
      <div className="mt-4 h-1.5 overflow-hidden bg-surface-3" aria-hidden="true">
        <div className={`h-full ${config.fill}`} style={{ width: `${safeScore}%` }} />
      </div>
      {signals.length > 0 ? (
        <div className="mt-5 border-t border-border pt-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">Señales observadas</p>
          <ul className="mt-2 space-y-2 text-xs leading-5 text-secondary">
            {signals.slice(0, 4).map((signal) => (
              <li key={signal} className="flex gap-2"><span className={`mt-2 h-1 w-1 shrink-0 ${config.fill}`} aria-hidden="true" /><span>{signal}</span></li>
            ))}
          </ul>
        </div>
      ) : null}
      {recommendedService ? (
        <div className="mt-4 flex items-start gap-2 border-t border-border pt-4 text-xs text-secondary">
          <Target className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
          <p><span className="font-semibold text-foreground">Servicio indicado por el score:</span> {recommendedService}</p>
        </div>
      ) : null}
    </section>
  );
}
