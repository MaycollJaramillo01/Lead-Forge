import Link from "next/link";
import { redirect } from "next/navigation";
import { Check, Download, Mail, Phone, ShieldCheck } from "lucide-react";
import { getOutreachReadiness } from "@/lib/outreach/readiness";
import { getWorkspaceId } from "@/lib/security/session";
import { getWorkspaceName } from "@/lib/workspaces";
import { EmailBatchButton } from "./email-batch-button";
import { LaneReadinessPanel } from "./lane-readiness";
import { SmartleadExportButton } from "./smartlead-export-button";
import { CampaignExportButton } from "./campaign-export-button";
import { WorkspaceEnrichButton } from "./workspace-enrich-button";

export const dynamic = "force-dynamic";

const exportCards = [
  {
    title: "Email verificado",
    description: "Solo direcciones con verificación de buzón, formato y MX. Reserva cada lead al canal email.",
    href: "/api/leads/export?format=email&reserve=true",
    label: "Descargar para Instantly / Smartlead",
    icon: Mail,
    reserves: true,
  },
  {
    title: "Depuración DNC",
    description: "Teléfonos E.164 para enviar al proveedor de National Do Not Call antes de marcar.",
    href: "/api/leads/export?format=dnc&reserve=false",
    label: "Descargar lista para DNC",
    icon: ShieldCheck,
    reserves: false,
  },
  {
    title: "Llamadas listas",
    description: "Solo DNC clear, E.164 y zona horaria resuelta. Reserva cada lead al canal call.",
    href: "/api/leads/export?format=call&reserve=true",
    label: "Descargar para dialer",
    icon: Phone,
    reserves: true,
  },
];

export default async function ExportsPage() {
  const workspaceId = await getWorkspaceId();
  if (!workspaceId) redirect("/login");
  const [readiness, workspaceName] = await Promise.all([
    getOutreachReadiness(workspaceId),
    getWorkspaceName(workspaceId),
  ]);
  // Mismo bloqueador que muestra el panel de arriba: son los leads que un lote
  // de enriquecimiento podría convertir en exportables.
  const enrichable = readiness.email.blockers
    .find((blocker) => blocker.label === "Con sitio web, sin email todavía")?.count ?? 0;
  return (
    <div className="space-y-5">
      <header>
        <p className="eyebrow">Salida de campaña</p>
        <h1 className="page-title mt-2 max-w-3xl">Un prospecto, un canal coordinado.</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Los exports de campaña reservan cada lead en su canal preferido. Un registro con email y teléfono no puede descargarse después para el otro canal sin liberar primero su batch.</p>
      </header>

      <LaneReadinessPanel readiness={readiness} />

      <section className="card p-5 sm:p-6">
        <p className="text-2xs font-semibold uppercase tracking-[0.14em] text-accent">Subcuenta activa</p>
        <h2 className="mt-3 font-display text-2xl tracking-[-0.025em]">Enriquecer {workspaceName ?? "esta subcuenta"}.</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">Corre el batch solo para la subcuenta actual. Útil cuando necesitas leads listos para una campaña concreta sin gastar presupuesto en el resto de la agencia.</p>
        <div className="mt-5 flex flex-wrap items-start gap-5">
          <WorkspaceEnrichButton workspaceName={workspaceName ?? "esta subcuenta"} pending={enrichable} />
        </div>
      </section>

      <section className="card-ink p-6 sm:p-7">
        <p className="text-2xs font-semibold uppercase tracking-[0.14em] text-accent">Email en lote</p>
        <h2 className="mt-3 font-display text-2xl tracking-[-0.025em]">Primero encuentra; después verifica.</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-ink-muted">El batch recorre todas las subcuentas repartiendo el lote según la cuota de Hunter de cada una, toma los scores más altos sin email, prioriza decision-makers y deja MX-only separado de mailbox-verified. Si una subcuenta agota su cuota o recibe 429/timeout, libera su resto como pendiente reintentable sin frenar a las demás.</p>
        <div className="mt-5 flex flex-wrap items-start gap-5">
          <EmailBatchButton workspaceName={workspaceName ?? "esta subcuenta"} pending={enrichable} />
          <p className="flex items-center gap-2 text-xs text-muted-foreground"><Check className="h-4 w-4 text-accent" /> Límite máximo por ejecución: 500</p>
        </div>
      </section>

      <SmartleadExportButton />

      <section className="grid gap-4 xl:grid-cols-3">
        {exportCards.map(({ title, description, href, label, icon: Icon, reserves }) => (
          <article key={title} className="card flex flex-col p-5 sm:p-6">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-primary-soft text-primary">
              <Icon className="h-5 w-5" strokeWidth={1.7} />
            </span>
            <h2 className="mt-4 font-display text-lg tracking-[-0.02em]">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
            {reserves ? (
              <CampaignExportButton href={href} label={label} />
            ) : (
              <Link href={href} className="btn-primary mt-6 self-start">
                <Download className="h-4 w-4" /> {label}
              </Link>
            )}
          </article>
        ))}
      </section>

      <section className="card flex flex-wrap items-center justify-between gap-4 p-5">
        <div><h2 className="section-title">Export analítico completo</h2><p className="mt-1 text-sm text-muted-foreground">Hasta 25,000 registros, sin reservarlos para outreach.</p></div>
        <Link href="/api/leads/export?format=all&reserve=false" className="btn-secondary"><Download className="h-4 w-4" /> CSV completo</Link>
      </section>

      <p className="text-xs leading-5 text-muted-foreground">Para filtrar por mercado, score o categoría antes de exportar, usa la <Link href="/leads" className="font-semibold text-primary hover:underline">base de leads</Link>. El CSV usa encabezados compatibles con herramientas de cold email y dialers.</p>
    </div>
  );
}
