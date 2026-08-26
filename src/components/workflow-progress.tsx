import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";

const STEPS = [
  { id: "discover", href: "/campaigns", label: "Descubrir", hint: "Crear un lote" },
  { id: "prioritize", href: "/leads", label: "Calificar", hint: "Comparar señales" },
  { id: "activate", href: "/exports", label: "Actuar", hint: "Enriquecer y exportar" },
] as const;

export type WorkflowStep = (typeof STEPS)[number]["id"];

export function WorkflowProgress({ current }: { current: WorkflowStep }) {
  const currentIndex = STEPS.findIndex((step) => step.id === current);

  return (
    <nav aria-label="Flujo operativo" className="overflow-x-auto border-y border-border bg-input">
      <ol className="flex min-w-[34rem] items-stretch">
        {STEPS.map((step, index) => {
          const active = step.id === current;
          const completed = index < currentIndex;
          return (
            <li key={step.id} className="flex min-w-0 flex-1 items-center">
              <Link
                href={step.href}
                aria-current={active ? "step" : undefined}
                className={`group flex min-h-12 min-w-0 flex-1 items-center gap-3 px-4 ${active ? "bg-primary-soft text-foreground" : "text-secondary hover:bg-surface-2 hover:text-foreground"}`}
              >
                <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-sm border font-mono text-[10px] font-semibold ${active ? "border-primary bg-primary text-primary-foreground" : completed ? "border-success/30 bg-success-soft text-success" : "border-border-strong bg-surface-2 text-muted-foreground"}`}>
                  {completed ? <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" /> : `0${index + 1}`}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold">{step.label}</span>
                  <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">{step.hint}</span>
                </span>
              </Link>
              {index < STEPS.length - 1 ? <ArrowRight className="mx-1 h-3.5 w-3.5 shrink-0 text-border-strong" aria-hidden="true" /> : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
