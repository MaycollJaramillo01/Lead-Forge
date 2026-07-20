import { AlertTriangle, ArrowUpRight, CheckCircle2, Flame, Gauge } from "lucide-react";
import type { LeadPriority } from "@/lib/lead-enrichment";

const PRIORITY = {
  critical: { label: "CRÍTICO · Contactar hoy", icon: Flame, shell: "border-red-700 bg-red-700 text-white", track: "bg-white/25", fill: "bg-white" },
  high: { label: "ALTO", icon: ArrowUpRight, shell: "border-orange-600 bg-orange-600 text-white", track: "bg-white/25", fill: "bg-white" },
  medium: { label: "MEDIO", icon: AlertTriangle, shell: "border-amber-300 bg-amber-300 text-amber-950", track: "bg-amber-950/15", fill: "bg-amber-950" },
  low: { label: "BAJO", icon: CheckCircle2, shell: "border-emerald-700 bg-emerald-700 text-white", track: "bg-white/25", fill: "bg-white" },
} satisfies Record<LeadPriority, { label: string; icon: typeof Flame; shell: string; track: string; fill: string }>;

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
      <div className={`min-w-[8.5rem] rounded-[0.75rem] border px-3 py-2 ${config.shell}`} aria-label={`Pain score ${safeScore} de 100, prioridad ${config.label}`}>
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-lg font-bold tabular-nums">{safeScore}<span className="text-[10px] opacity-70">/100</span></span>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </div>
        <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.08em]">{config.label}</p>
        <div className={`mt-2 h-1 overflow-hidden rounded-full ${config.track}`}>
          <div className={`h-full rounded-full ${config.fill}`} style={{ width: `${safeScore}%` }} />
        </div>
      </div>
    );
  }

  return (
    <section className={`rounded-[1rem] border p-5 ${config.shell}`} aria-labelledby="pain-score-title">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p id="pain-score-title" className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.1em]"><Icon className="h-4 w-4" aria-hidden="true" /> {config.label}</p>
          <p className="mt-2 font-mono text-4xl font-bold tabular-nums">{safeScore}<span className="text-sm opacity-70">/100</span></p>
        </div>
        <Gauge className="h-7 w-7 opacity-80" aria-hidden="true" />
      </div>
      <div className={`mt-4 h-2 overflow-hidden rounded-full ${config.track}`} aria-hidden="true">
        <div className={`h-full rounded-full ${config.fill}`} style={{ width: `${safeScore}%` }} />
      </div>
      {signals.length > 0 && (
        <ul className="mt-4 space-y-1.5 text-sm">
          {signals.slice(0, 4).map((signal) => <li key={signal} className="flex gap-2"><span aria-hidden="true">•</span><span>{signal}</span></li>)}
        </ul>
      )}
      {recommendedService && <p className="mt-4 border-t border-current/20 pt-3 text-sm"><span className="font-semibold">Servicio recomendado:</span> {recommendedService}</p>}
    </section>
  );
}
