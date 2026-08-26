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
    <article className="p-4 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <Icon className="h-4 w-4 text-primary" strokeWidth={1.7} />
          <h3 className="mt-3 text-sm font-semibold">{title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        </div>
        <div className="text-right">
          <p className={`metric ${lane.ready > 0 ? "text-primary" : "text-muted-foreground"}`}>
            {numberFormat.format(lane.ready)}
          </p>
          <p className="mt-1 eyebrow-muted">Exportables</p>
        </div>
      </div>

      {lane.ready === 0 ? (
        <p className="alert-warning mt-5">
          Este export descargaría un CSV vacío. Resolvé primero lo que aparece abajo.
        </p>
      ) : null}

      {lane.blockers.length ? (
        <div className="mt-5">
          <p className="eyebrow-muted">
            No exportables ({numberFormat.format(blocked)})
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
        <h2 className="font-display text-xl tracking-[-0.02em]">Qué sale a cada campaña</h2>
        <p className="text-sm text-muted-foreground">
          {numberFormat.format(readiness.totalLeads)} leads en la base
        </p>
      </div>
      <div className="data-panel mt-4 grid divide-y divide-border lg:grid-cols-2 lg:divide-x lg:divide-y-0">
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
