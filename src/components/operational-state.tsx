import { AlertTriangle, Inbox, type LucideIcon, RotateCcw } from "lucide-react";

type Tone = "neutral" | "info" | "success" | "warning" | "danger";

const TONES: Record<Tone, { shell: string; dot: string }> = {
  neutral: { shell: "border-border bg-surface-2 text-secondary", dot: "bg-muted-foreground" },
  info: { shell: "border-trace/25 bg-trace-soft text-trace", dot: "bg-trace" },
  success: { shell: "border-success/25 bg-success-soft text-success", dot: "bg-success" },
  warning: { shell: "border-warning/25 bg-warning-soft text-warning", dot: "bg-warning" },
  danger: { shell: "border-danger/25 bg-danger-soft text-danger", dot: "bg-danger" },
};

export function StatusBadge({ label, tone = "neutral" }: { label: string; tone?: Tone }) {
  const config = TONES[tone];
  return (
    <span className={`inline-flex min-h-5 items-center gap-1.5 rounded-sm border px-1.5 py-0.5 text-2xs font-semibold ${config.shell}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${config.dot}`} aria-hidden="true" />
      {label}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon: Icon = Inbox,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <section className="state-panel" aria-labelledby="empty-state-title">
      <div className="max-w-md">
        <Icon className="mx-auto h-7 w-7 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
        <h2 id="empty-state-title" className="mt-4 section-title">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
        {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
      </div>
    </section>
  );
}

export function InlineError({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <section role="alert" className="rounded-md border border-danger/25 bg-danger-soft p-4 text-danger">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.7} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">{title}</h2>
          <p className="mt-1 text-xs leading-5 text-secondary">{description}</p>
          {action ? <div className="mt-3">{action}</div> : null}
        </div>
      </div>
    </section>
  );
}

export function TableSkeleton({ rows = 7, columns = 6 }: { rows?: number; columns?: number }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface" role="status" aria-label="Cargando registros">
      <div className="grid h-9 items-center gap-4 border-b border-border bg-input px-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {Array.from({ length: columns }, (_, index) => <span key={index} className="skeleton h-2.5 w-3/5" />)}
      </div>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="grid min-h-12 items-center gap-4 border-b border-border px-4 last:border-b-0" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {Array.from({ length: columns }, (_, column) => <span key={column} className={`skeleton h-3 ${column === 0 ? "w-4/5" : "w-3/5"}`} />)}
        </div>
      ))}
      <span className="sr-only">Los registros se están cargando.</span>
    </div>
  );
}

export function RetryLabel() {
  return <><RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Reintentar</>;
}
