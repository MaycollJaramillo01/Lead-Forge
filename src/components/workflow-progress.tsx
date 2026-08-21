import Link from "next/link";
import { Check } from "lucide-react";

const STEPS = [
  { id: "discover", href: "/campaigns", label: "Descubrir", hint: "Encuentra negocios" },
  { id: "prioritize", href: "/leads", label: "Priorizar", hint: "Filtra oportunidades" },
  { id: "activate", href: "/exports", label: "Activar", hint: "Prepara la campaña" },
] as const;

export type WorkflowStep = (typeof STEPS)[number]["id"];

export function WorkflowProgress({ current }: { current: WorkflowStep }) {
  const currentIndex = STEPS.findIndex((step) => step.id === current);

  return (
    <nav aria-label="Flujo de trabajo" className="rounded-2xl bg-surface-sunken p-1.5">
      <ol className="grid grid-cols-3 gap-1">
        {STEPS.map((step, index) => {
          const active = step.id === current;
          const completed = index < currentIndex;

          return (
            <li key={step.id}>
              <Link
                href={step.href}
                aria-current={active ? "step" : undefined}
                className={`group flex min-h-14 items-center gap-2.5 rounded-xl px-2.5 py-2 transition-all duration-fast sm:px-4 ${
                  active
                    ? "bg-surface text-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-surface/60 hover:text-foreground"
                }`}
              >
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg font-mono text-2xs font-semibold ${
                  active
                    ? "bg-primary text-primary-foreground"
                    : completed
                      ? "bg-success-soft text-success-foreground"
                      : "bg-muted text-muted-foreground"
                }`}>
                  {completed ? <Check className="h-3.5 w-3.5" strokeWidth={2.2} /> : `0${index + 1}`}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold sm:text-sm">{step.label}</span>
                  <span className="hidden truncate text-2xs text-muted-foreground sm:block">{step.hint}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
