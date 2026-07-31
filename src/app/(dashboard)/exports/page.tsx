import Link from "next/link";
import { Check, Download, Mail, Phone, ShieldCheck } from "lucide-react";
import { EmailBatchButton } from "./email-batch-button";
import { SmartleadExportButton } from "./smartlead-export-button";
import { CampaignExportButton } from "./campaign-export-button";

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

export default function ExportsPage() {
  return (
    <div className="space-y-9">
      <header>
        <p className="text-xs font-semibold tracking-[0.12em] text-primary">SALIDA DE CAMPAÑA</p>
        <h1 className="mt-3 max-w-3xl font-display text-4xl font-semibold leading-none tracking-[-0.055em] sm:text-5xl">Un prospecto, un canal coordinado.</h1>
        <p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground">Los exports de campaña reservan cada lead en su canal preferido. Un registro con email y teléfono no puede descargarse después para el otro canal sin liberar primero su batch.</p>
      </header>

      <section className="rounded-[1.25rem] bg-[#17231c] p-6 text-white sm:p-8">
        <p className="text-xs font-semibold tracking-[0.1em] text-[#b8d49d]">EMAIL EN LOTE</p>
        <h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.04em]">Primero encuentra; después verifica.</h2>
        <p className="mt-4 max-w-2xl text-sm leading-6 text-white/55">El batch toma los scores más altos sin email, prioriza decision-makers de Hunter y deja MX-only separado de mailbox-verified. Si llega al presupuesto o recibe 429/timeout, libera el resto como pendiente reintentable.</p>
        <div className="mt-6 flex flex-wrap items-center gap-5">
          <EmailBatchButton />
          <p className="flex items-center gap-2 text-xs text-white/60"><Check className="h-4 w-4 text-[#b8d49d]" /> Límite máximo por ejecución: 500</p>
        </div>
      </section>

      <section className="rounded-[1.25rem] bg-[#17231c] p-6 text-white sm:p-8">
        <p className="text-xs font-semibold tracking-[0.1em] text-[#b8d49d]">SINCRONIZACIÓN SMARTLEAD</p>
        <h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.04em]">Enriquece primero; sincroniza después.</h2>
        <p className="mt-4 max-w-2xl text-sm leading-6 text-white/55">Antes de enviarlos, completa el contacto del dueño, audita su web y calcula señales de dolor, prioridad y servicio recomendado. Solo los leads enriquecidos correctamente llegan a Smartlead; los fallidos quedan pendientes para reintento.</p>
        <div className="mt-6 flex flex-wrap items-center gap-5">
          <SmartleadExportButton />
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        {exportCards.map(({ title, description, href, label, icon: Icon, reserves }) => (
          <article key={title} className="rounded-[1.2rem] border border-border bg-white/[0.74] p-6">
            <Icon className="h-6 w-6 text-primary" strokeWidth={1.7} />
            <h2 className="mt-5 font-display text-2xl font-semibold tracking-[-0.035em]">{title}</h2>
            <p className="mt-3 min-h-20 text-sm leading-6 text-muted-foreground">{description}</p>
            {reserves ? (
              <CampaignExportButton href={href} label={label} />
            ) : (
              <Link href={href} className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-[0.7rem] bg-foreground px-4 text-sm font-semibold text-white hover:bg-primary">
                <Download className="h-4 w-4" /> {label}
              </Link>
            )}
          </article>
        ))}
      </section>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-[1.1rem] border border-border bg-white/[0.65] p-5">
        <div><h2 className="font-display text-xl font-semibold">Export analítico completo</h2><p className="mt-1 text-sm text-muted-foreground">Hasta 25,000 registros, sin reservarlos para outreach.</p></div>
        <Link href="/api/leads/export?format=all&reserve=false" className="inline-flex min-h-11 items-center gap-2 rounded-[0.7rem] border border-border bg-white px-4 text-sm font-semibold hover:border-primary/40"><Download className="h-4 w-4" /> CSV completo</Link>
      </section>

      <p className="text-xs leading-5 text-muted-foreground">Para filtrar por mercado, score o categoría antes de exportar, usa la <Link href="/leads" className="font-semibold text-primary hover:underline">base de leads</Link>. El CSV usa encabezados compatibles con herramientas de cold email y dialers.</p>
    </div>
  );
}
