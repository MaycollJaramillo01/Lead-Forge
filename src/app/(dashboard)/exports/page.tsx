import Link from "next/link";
import { redirect } from "next/navigation";
import { Download, Mail, Phone, ShieldCheck } from "lucide-react";
import { getOutreachReadiness } from "@/lib/outreach/readiness";
import { getWorkspaceId } from "@/lib/security/session";
import { getWorkspaceName } from "@/lib/workspaces";
import { EmailBatchButton } from "./email-batch-button";
import { LaneReadinessPanel } from "./lane-readiness";
import { SmartleadExportButton } from "./smartlead-export-button";
import { CampaignExportButton } from "./campaign-export-button";
import { WorkspaceEnrichButton } from "./workspace-enrich-button";
import { WorkflowProgress } from "@/components/workflow-progress";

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
        <p className="eyebrow">Paso 3 · Activar</p>
        <h1 className="page-title mt-2 max-w-3xl">Convierte leads priorizados en una campaña lista.</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Primero revisa qué contactos están listos, completa los datos que faltan y luego elige entre enviar o descargar.</p>
      </header>

      <WorkflowProgress current="activate" />

      <LaneReadinessPanel readiness={readiness} />

      <section className="card-ink overflow-hidden">
        <div className="border-b border-white/[0.08] px-5 py-5 sm:px-6">
          <p className="text-2xs font-semibold uppercase tracking-[0.14em] text-accent">Preparación</p>
          <h2 className="mt-2 font-display text-xl tracking-[-0.02em]">Completa los emails que faltan</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-ink-muted">Elige si quieres concentrar el presupuesto en el cliente activo o repartirlo entre toda la agencia.</p>
        </div>
        <div className="grid divide-y divide-white/[0.08] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          <article className="p-5 sm:p-6">
            <p className="text-2xs font-semibold uppercase tracking-[0.12em] text-ink-muted">Opción A · cliente activo</p>
            <h3 className="mt-2 text-base font-semibold text-ink-foreground">Solo {workspaceName ?? "este cliente"}</h3>
            <p className="mt-2 text-sm leading-6 text-ink-muted">Úsalo cuando una campaña concreta necesita contactos listos primero.</p>
            <div className="mt-5"><WorkspaceEnrichButton workspaceName={workspaceName ?? "este cliente"} pending={enrichable} /></div>
          </article>
          <article className="p-5 sm:p-6">
            <p className="text-2xs font-semibold uppercase tracking-[0.12em] text-ink-muted">Opción B · toda la agencia</p>
            <h3 className="mt-2 text-base font-semibold text-ink-foreground">Repartir por cuota</h3>
            <p className="mt-2 text-sm leading-6 text-ink-muted">Distribuye el lote entre clientes según su cuota de Hunter. Máximo 500 por ejecución.</p>
            <div className="mt-5"><EmailBatchButton workspaceName={workspaceName ?? "este cliente"} pending={enrichable} /></div>
          </article>
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <p className="eyebrow">Enviar</p>
          <h2 className="section-title mt-2">Crea o sincroniza una campaña</h2>
          <p className="mt-1 text-sm text-muted-foreground">Usa Smartlead cuando quieras pasar de la preparación al envío sin descargar archivos.</p>
        </div>
        <SmartleadExportButton />
      </section>

      <section className="space-y-3">
        <div>
          <p className="eyebrow">Descargar</p>
          <h2 className="section-title mt-2">O prepara un archivo para otra herramienta</h2>
          <p className="mt-1 text-sm text-muted-foreground">Cada opción explica qué valida y si reserva los leads para evitar contactos duplicados.</p>
        </div>
        <div className="grid gap-4 xl:grid-cols-3">
          {exportCards.map(({ title, description, href, label, icon: Icon, reserves }) => (
            <article key={title} className="card flex flex-col p-5 transition-all duration-fast hover:-translate-y-0.5 hover:border-border-strong hover:shadow-md sm:p-6">
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-primary-soft text-primary">
                <Icon className="h-5 w-5" strokeWidth={1.7} />
              </span>
              <h3 className="mt-4 font-display text-lg tracking-[-0.02em]">{title}</h3>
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
        </div>
      </section>

      <section className="card flex flex-wrap items-center justify-between gap-4 p-5">
        <div><h2 className="section-title">Export analítico completo</h2><p className="mt-1 text-sm text-muted-foreground">Hasta 25,000 registros, sin reservarlos para outreach.</p></div>
        <Link href="/api/leads/export?format=all&reserve=false" className="btn-secondary"><Download className="h-4 w-4" /> CSV completo</Link>
      </section>

      <p className="text-xs leading-5 text-muted-foreground">Para filtrar por mercado, score o categoría antes de exportar, usa la <Link href="/leads" className="font-semibold text-primary hover:underline">base de leads</Link>. El CSV usa encabezados compatibles con herramientas de cold email y dialers.</p>
    </div>
  );
}
