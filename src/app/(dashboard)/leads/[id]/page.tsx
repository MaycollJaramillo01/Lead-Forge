import Link from "next/link";
import { notFound } from "next/navigation";
import { neon } from "@neondatabase/serverless";
import { ArrowLeft, Database, ExternalLink, Globe2, MapPin, Phone } from "lucide-react";
import { inspectWhatsAppNumber } from "@/lib/contact/whatsapp";
import { ContactActions } from "./contact-actions";

export const dynamic = "force-dynamic";
export default async function LeadDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = neon(process.env.DATABASE_URL!);
  const [lead] = await db`
    SELECT l.*, t.keyword, t.provider
    FROM leads l LEFT JOIN scrape_tasks t ON t.id = l.task_id
    WHERE l.id = ${id} LIMIT 1
  `;
  if (!lead) notFound();

  const address = [lead.street, lead.city, lead.region, lead.postal_code].filter(Boolean).join(", ");
  const whatsapp = inspectWhatsAppNumber(lead.phone ? String(lead.phone) : null);

  return (
    <div className="space-y-7">
      <Link href="/leads" className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Volver a la base</Link>

      <header className="grid gap-6 border-b border-border pb-8 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs"><span className="rounded-[0.4rem] bg-muted px-2 py-1 font-semibold">{String(lead.source)}</span><span className={lead.is_active ? "font-semibold text-primary" : "text-muted-foreground"}>{lead.is_active ? "Negocio activo" : "Estado sin confirmar"}</span></div>
          <h1 className="mt-4 max-w-4xl font-display text-4xl font-semibold leading-[1.02] tracking-[-0.055em] sm:text-5xl">{String(lead.name)}</h1>
          <p className="mt-4 flex max-w-2xl items-start gap-2 text-sm leading-6 text-muted-foreground"><MapPin className="mt-1 h-4 w-4 shrink-0" strokeWidth={1.8} /> {address || "Dirección no disponible"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {lead.phone && <a href={`tel:${String(lead.phone)}`} className="inline-flex min-h-11 items-center gap-2 rounded-[0.7rem] bg-foreground px-4 text-sm font-semibold text-white hover:bg-primary"><Phone className="h-4 w-4" /> Llamar</a>}
          {lead.website && <a href={String(lead.website)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-[0.7rem] border border-border bg-white px-4 text-sm font-semibold hover:border-primary/40"><ExternalLink className="h-4 w-4" /> Abrir sitio</a>}
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[1.12fr_0.88fr]">
        <section className="rounded-[1.2rem] border border-border bg-white/[0.72] p-5 sm:p-6">
          <div className="mb-6 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-[0.7rem] bg-primary/10 text-primary"><Phone className="h-4 w-4" /></span><div><h2 className="font-display text-xl font-semibold tracking-[-0.025em]">Contacto y mercado</h2><p className="text-xs text-muted-foreground">Datos disponibles para revisión</p></div></div>
          <dl className="grid gap-x-8 gap-y-0 sm:grid-cols-2">
            <Row label="Teléfono" value={lead.phone || "Sin teléfono"} />
            <Row label="Sitio web" value={lead.website ? <a href={String(lead.website)} target="_blank" rel="noopener noreferrer" className="break-all font-semibold text-primary hover:underline">{String(lead.website)}</a> : <span className="font-semibold text-primary">Sin sitio web</span>} />
            <Row label="Categoría" value={lead.category} />
            <Row label="Ciudad" value={lead.city} />
            <Row label="Estado" value={lead.region} />
            <Row label="ZIP" value={lead.postal_code} />
            <Row label="País" value={lead.country} />
            <Row label="Estado comercial" value={lead.is_active ? "Activo" : "Sin confirmar"} />
          </dl>
          <ContactActions
            leadId={String(lead.id)}
            website={lead.website ? String(lead.website) : null}
            initialEmail={lead.email ? String(lead.email) : null}
            whatsapp={whatsapp}
          />
        </section>

        <section className="rounded-[1.2rem] bg-[#17231c] p-5 text-white sm:p-6">
          <div className="mb-6 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-[0.7rem] bg-white/10 text-[#dce9c9]"><Database className="h-4 w-4" /></span><div><h2 className="font-display text-xl font-semibold tracking-[-0.025em]">Trazabilidad</h2><p className="text-xs text-white/40">Origen de este registro</p></div></div>
          <dl>
            <DarkRow label="Proveedor" value={lead.provider || lead.source} />
            <DarkRow label="Búsqueda" value={lead.keyword} />
            <DarkRow label="Ubicación solicitada" value={lead.location} />
            {lead.latitude && lead.longitude && <DarkRow label="Coordenadas" value={`${Number(lead.latitude).toFixed(5)}, ${Number(lead.longitude).toFixed(5)}`} />}
            <DarkRow label="Capturado" value={lead.created_at ? new Date(lead.created_at as string).toLocaleString("es-MX") : null} />
          </dl>
          <div className="mt-7 border-t border-white/10 pt-5 text-xs leading-5 text-white/40"><Globe2 className="mb-2 h-4 w-4" /> Revisa la fuente y confirma los datos antes de iniciar contacto comercial.</div>
        </section>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="border-t border-border py-4 first:border-t-0"><dt className="text-xs font-semibold text-muted-foreground">{label}</dt><dd className="mt-1.5 text-sm">{value || "—"}</dd></div>;
}

function DarkRow({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="grid grid-cols-[8rem_1fr] gap-4 border-t border-white/10 py-4 first:border-t-0"><dt className="text-xs font-medium text-white/40">{label}</dt><dd className="break-words text-sm text-white/[0.82]">{value || "—"}</dd></div>;
}
