import { Mail, Phone } from "lucide-react";
import type { LaneReadiness, OutreachReadiness } from "@/lib/outreach/readiness";

const numberFormat = new Intl.NumberFormat("es-419");

function LaneCard({
  title,
  subtitle,
  lane,
  icon: Icon,
}: {
  title: string;
  subtitle: string;
  lane: LaneReadiness;
  icon: typeof Phone;
}) {
  const blocked = lane.blockers.reduce((sum, blocker) => sum + blocker.count, 0);
  return (
    <article className="rounded-[1.2rem] border border-border bg-white/[0.74] p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <Icon className="h-6 w-6 text-primary" strokeWidth={1.7} />
          <h3 className="mt-4 font-display text-2xl font-semibold tracking-[-0.035em]">{title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        </div>
        <div className="text-right">
          <p className={`font-display text-4xl font-semibold tracking-[-0.05em] ${lane.ready > 0 ? "text-primary" : "text-muted-foreground"}`}>
            {numberFormat.format(lane.ready)}
          </p>
          <p className="text-xs font-semibold tracking-[0.08em] text-muted-foreground">EXPORTABLES</p>
        </div>
      </div>

      {lane.ready === 0 ? (
        <p className="mt-5 rounded-[0.7rem] bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
          Este export descargaría un CSV vacío. Resolvé primero lo que aparece abajo.
        </p>
      ) : null}

      {lane.blockers.length ? (
        <div className="mt-5">
          <p className="text-xs font-semibold tracking-[0.08em] text-muted-foreground">
            NO EXPORTABLES ({numberFormat.format(blocked)})
          </p>
          <ul className="mt-3 space-y-2.5">
            {lane.blockers.map((blocker) => (
              <li key={blocker.label} className="text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-foreground">{blocker.label}</span>
                  <span className="shrink-0 font-semibold tabular-nums">{numberFormat.format(blocker.count)}</span>
                </div>
                {blocker.hint ? <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{blocker.hint}</p> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </article>
  );
}

/** Cuántos leads salen hoy a cada campaña y qué frena al resto. */
export function LaneReadinessPanel({ readiness }: { readiness: OutreachReadiness }) {
  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-2xl font-semibold tracking-[-0.035em]">Qué sale a cada campaña</h2>
        <p className="text-sm text-muted-foreground">
          {numberFormat.format(readiness.totalLeads)} leads en la base
        </p>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <LaneCard
          title="Campaña de llamadas"
          subtitle="Teléfono E.164, DNC clear y zona horaria."
          lane={readiness.call}
          icon={Phone}
        />
        <LaneCard
          title="Campaña de cold email"
          subtitle="Buzón verificado, sin supresiones."
          lane={readiness.email}
          icon={Mail}
        />
      </div>
    </section>
  );
}
