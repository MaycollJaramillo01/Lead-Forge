import Link from "next/link";
import { notFound } from "next/navigation";
import { neon } from "@neondatabase/serverless";
import { ArrowLeft, CircleAlert, Database, ExternalLink, Gauge, Globe2, Layers3, LockKeyhole, Mail, MapPin, Phone, Target } from "lucide-react";
import { inspectWhatsAppNumber } from "@/lib/contact/whatsapp";
import { LeadScoreBadge } from "@/components/lead-score-badge";
import type { LeadPriority } from "@/lib/lead-enrichment";
import { CallBriefPanel } from "./call-brief";
import { ContactActions } from "./contact-actions";
import { RunAnalysisButton } from "./run-analysis";
import { isWithinCallingWindow, resolveLeadTimeZone, toE164 } from "@/lib/outreach/channel";
import { getWorkspaceId } from "@/lib/security/session";

export const dynamic = "force-dynamic";
export default async function LeadDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ task?: string }>;
}) {
  const { id } = await params;
  const { task } = await searchParams;
  const taskId = task && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(task)
    ? task
    : null;
  // Sin este filtro la página mostraba cualquier lead por id, aunque fuera de
  // otra subcuenta: bastaba con escribir la URL. La ruta API equivalente ya lo
  // acotaba, esta no.
  const workspaceId = await getWorkspaceId();
  if (!workspaceId) notFound();
  const db = neon(process.env.DATABASE_URL!);
  const rows = taskId ? await db`
    SELECT l.*,
           tl.business_name_snapshot AS name,
           tl.phone_snapshot AS phone,
           COALESCE(tl.source_snapshot, l.source) AS source,
           tl.captured_at AS created_at,
           task.keyword, task.provider, task.location AS task_location
    FROM leads l
    JOIN task_leads tl ON tl.lead_id = l.id AND tl.task_id = ${taskId}
    JOIN scrape_tasks task ON task.id = tl.task_id
    WHERE l.id = ${id} AND l.workspace_id = ${workspaceId}
      AND LOWER(COALESCE(l.source, '')) <> 'yelp'
    LIMIT 1
  ` : await db`
    SELECT l.*, t.keyword, t.provider, t.location AS task_location
    FROM leads l
    LEFT JOIN LATERAL (
      SELECT task.keyword, task.provider, task.location
      FROM task_leads tl
      JOIN scrape_tasks task ON task.id = tl.task_id
      WHERE tl.lead_id = l.id
      ORDER BY tl.matched_at DESC
      LIMIT 1
    ) t ON true
    WHERE l.id = ${id} AND l.workspace_id = ${workspaceId}
      AND LOWER(COALESCE(l.source, '')) <> 'yelp'
    LIMIT 1
  `;
  const [lead] = rows as Array<Record<string, any>>;
  if (!lead) notFound();

  const address = [lead.street, lead.city, lead.region, lead.postal_code].filter(Boolean).join(", ");
  const whatsapp = inspectWhatsAppNumber(lead.phone ? String(lead.phone) : null);
  const breakdown = (lead.score_breakdown ?? {}) as Record<string, unknown>;
  const recommendedService = breakdown.recommended_service === "ads" ? "Campañas Ads" : "Sitio web";
  const scoreReasons = Object.entries(breakdown)
    .filter(([key, value]) => key !== "recommended_service" && !key.endsWith("_fit") && key !== "contactability" && typeof value === "number" && value > 0)
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .slice(0, 4);
  const painSignals = Array.isArray(lead.pain_signals) ? lead.pain_signals.filter((item: unknown): item is string => typeof item === "string") : [];
  const pageSpeedIssues = Array.isArray(lead.page_speed_issues) ? lead.page_speed_issues.filter((item: unknown): item is string => typeof item === "string") : [];

  // La auditoría del scraping vive en audit_data; el enriquecimiento manual llena
  // las columnas dedicadas. La tarjeta usa lo que exista de ambas fuentes.
  const auditData = (lead.audit_data && typeof lead.audit_data === "object" ? lead.audit_data : null) as Record<string, any> | null;
  const auditTech = (auditData?.techStack && typeof auditData.techStack === "object" ? auditData.techStack : null) as Record<string, unknown> | null;
  const auditCms = auditTech && typeof auditTech.cms === "string" ? auditTech.cms : null;
  const pageSpeedScore = lead.page_speed_score ?? (auditData?.perfScore != null ? Math.round(Number(auditData.perfScore) * 100) : null);
  const hasSsl = lead.has_ssl ?? (auditData ? Boolean(auditData.hasHttps) : null);
  const hasCms = lead.has_cms ?? (auditData ? Boolean(auditCms) : null);

  const techStackDb = Array.isArray(lead.tech_stack) ? lead.tech_stack.filter((item: unknown): item is string => typeof item === "string") : [];
  const auditTechnologies = Array.isArray(auditTech?.technologies) ? auditTech.technologies.filter((item: unknown): item is string => typeof item === "string") : [];
  const techStack = techStackDb.length ? techStackDb : [...new Set([...(auditCms ? [auditCms] : []), ...auditTechnologies])];
  const hasWebsite = Boolean(lead.website);
  const analysisPending = hasWebsite && pageSpeedScore == null && lead.has_ssl == null && auditData == null;
  const priority = ["critical", "high", "medium", "low"].includes(String(lead.priority)) ? lead.priority as LeadPriority : "low";
  const phoneE164 = toE164(
    lead.phone_e164 ? String(lead.phone_e164) : lead.phone ? String(lead.phone) : null,
    lead.country ? String(lead.country) : null,
  );
  const phoneTimeZone =
    (lead.phone_timezone ? String(lead.phone_timezone) : null) ||
    resolveLeadTimeZone(
      lead.country ? String(lead.country) : null,
      lead.region ? String(lead.region) : null,
      lead.latitude == null ? null : Number(lead.latitude),
      lead.longitude == null ? null : Number(lead.longitude),
      lead.city ? String(lead.city) : null,
    );
  const withinCallingWindow = isWithinCallingWindow(phoneTimeZone);
  const callReady = Boolean(phoneE164 && phoneTimeZone && lead.dnc_status === "clear" && withinCallingWindow);

  return (
    <div className="space-y-5">
      <Link href={taskId ? `/leads?task=${encodeURIComponent(taskId)}` : "/leads"} className="inline-flex min-h-8 items-center gap-2 text-xs font-semibold text-text-tertiary hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Volver a Lead Explorer</Link>

      <header className="grid gap-5 border-b border-border pb-5 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2"><span className="badge-neutral">{String(lead.source)}</span><span className={lead.is_active ? "badge-success" : "badge-neutral"}>{lead.is_active ? "Negocio activo" : "Estado sin confirmar"}</span></div>
          <p className="eyebrow mt-4">Lead dossier · Intelligence record</p>
          <h1 className="page-title mt-2 max-w-4xl">{String(lead.name)}</h1>
          <p className="mt-2 flex max-w-2xl items-start gap-2 text-sm leading-6 text-text-secondary"><MapPin className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} /> {address || "Dirección no disponible"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {callReady && <a href={`tel:${phoneE164}`} className="btn-primary"><Phone className="h-4 w-4" /> Llamar</a>}
          {lead.phone && !callReady && <span title="Requiere E.164, zona horaria, DNC clear y horario local de 08:00 a 21:00" className="btn cursor-not-allowed border border-border bg-surface-sunken text-text-tertiary"><Phone className="h-4 w-4" /> Llamada bloqueada</span>}
          {lead.website && <a href={String(lead.website)} target="_blank" rel="noopener noreferrer" className="btn-secondary"><ExternalLink className="h-4 w-4" /> Abrir sitio</a>}
        </div>
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <main className="space-y-5">
          <section className="data-panel p-4 sm:p-5" aria-labelledby="digital-analysis-title">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div><p className="eyebrow-muted">Evidencia digital</p><h2 id="digital-analysis-title" className="section-title mt-1">Análisis del sitio</h2><p className="mt-1 text-xs text-text-tertiary">Rendimiento, seguridad y tecnología detectada.</p></div>
              {hasWebsite && <RunAnalysisButton leadId={String(lead.id)} pending={analysisPending} />}
            </div>
            {!hasWebsite && <p className="mt-4 border-l-2 border-primary bg-primary-soft p-3 text-sm text-text-secondary">Este negocio no tiene sitio web registrado. El análisis técnico no aplica.</p>}
            <div className="mt-5 grid border-y border-border sm:grid-cols-3">
              <Metric label="PageSpeed" value={!hasWebsite ? "Sin sitio web" : pageSpeedScore == null ? "Pendiente" : `${pageSpeedScore}/100`} icon={Gauge} />
              <Metric label="Seguridad" value={!hasWebsite ? "Sin sitio web" : hasSsl == null ? "Pendiente" : hasSsl ? "SSL activo" : "Sin SSL"} icon={LockKeyhole} />
              <Metric label="CMS" value={!hasWebsite ? "Sin sitio web" : hasCms == null ? "Pendiente" : hasCms ? "Detectado" : "No detectado"} icon={Layers3} />
            </div>
            {techStack.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{techStack.map((tech: string) => <span key={tech} className="badge-neutral">{tech}</span>)}</div>}
            {pageSpeedIssues.length > 0 && <ul className="mt-4 divide-y divide-border border-y border-border text-sm">{pageSpeedIssues.map((issue: string) => <li key={issue} className="flex items-start gap-2 py-3 text-text-secondary"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" /> {issue}</li>)}</ul>}
          </section>

          <section className="data-panel p-4 sm:p-5" aria-labelledby="commercial-analysis-title">
            <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="eyebrow-muted">Señales comerciales</p><h2 id="commercial-analysis-title" className="section-title mt-1">Razones detrás de la prioridad</h2><p className="mt-1 text-xs text-text-tertiary">Indicadores observables; no representan una garantía de compra.</p></div><div className="text-right"><p className="font-mono text-2xl font-semibold tabular-nums">{String(lead.opportunity_score ?? 0)}</p><p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">{String(lead.opportunity_band ?? "cold")}</p></div></div>
            <div className="mt-5 grid border-y border-border sm:grid-cols-3"><ScoreCard label="Fit sitio web" value={Number(lead.website_fit_score ?? 0)} /><ScoreCard label="Fit campañas Ads" value={Number(lead.ads_fit_score ?? 0)} /><ScoreCard label="Contactabilidad" value={Number(lead.contactability_score ?? 0)} /></div>
            <div className="mt-5 grid gap-5 md:grid-cols-[0.65fr_1.35fr]"><div><p className="eyebrow-muted">Servicio recomendado</p><p className="mt-2 font-display text-xl">{recommendedService}</p></div><div><p className="eyebrow-muted">Señales principales</p><div className="mt-2 flex flex-wrap gap-2">{scoreReasons.length ? scoreReasons.map(([key]) => <span key={key} className="badge-neutral">{reasonLabel(key)}</span>) : <span className="text-sm text-text-tertiary">Aún no hay suficientes señales.</span>}</div></div></div>
          </section>

          <CallBriefPanel leadId={String(lead.id)} hasPhone={Boolean(lead.phone)} />

          <section className="data-panel p-4 sm:p-5" aria-labelledby="contact-market-title">
            <div className="mb-4"><p className="eyebrow-muted">Registro verificable</p><h2 id="contact-market-title" className="section-title mt-1">Contacto y mercado</h2></div>
            <dl className="grid gap-x-8 sm:grid-cols-2">
              <Row label="Email del responsable" value={lead.owner_email ? <a href={`mailto:${String(lead.owner_email)}`} className="inline-flex items-center gap-2 font-semibold text-primary hover:underline"><Mail className="h-4 w-4" /> {String(lead.owner_email)}</a> : "No encontrado"} />
              <Row label="Responsable" value={[lead.owner_name, lead.owner_position].filter(Boolean).join(" · ") || "No identificado"} />
              <Row label="Teléfono" value={lead.phone || "Sin teléfono"} />
              <Row label="Sitio web" value={lead.website ? <a href={String(lead.website)} target="_blank" rel="noopener noreferrer" className="break-all font-semibold text-primary hover:underline">{String(lead.website)}</a> : <span className="font-semibold text-primary">Sin sitio web</span>} />
              <Row label="Categoría" value={lead.category} /><Row label="Ciudad" value={lead.city} /><Row label="Estado" value={lead.region} /><Row label="ZIP" value={lead.postal_code} /><Row label="País" value={lead.country} /><Row label="Estado comercial" value={lead.is_active ? "Activo" : "Sin confirmar"} />
            </dl>
            <ContactActions leadId={String(lead.id)} website={lead.website ? String(lead.website) : null} initialEmail={lead.email ? String(lead.email) : null} whatsapp={whatsapp} />
          </section>
        </main>

        <aside className="space-y-4 xl:sticky xl:top-[4.75rem]" aria-label="Resumen de decisión">
          <LeadScoreBadge score={Number(lead.pain_score ?? 0)} priority={priority} signals={painSignals} recommendedService={lead.recommended_service ? String(lead.recommended_service) : undefined} />
          <section className="data-panel p-4">
            <div className="flex items-center gap-2"><Target className="h-4 w-4 text-primary" /><h2 className="text-sm font-semibold">Decisión comercial</h2></div>
            <dl className="mt-3 divide-y divide-border border-y border-border"><Row label="Score de oportunidad" value={<span className="font-mono font-semibold">{String(lead.opportunity_score ?? 0)}</span>} /><Row label="Servicio recomendado" value={recommendedService} /><Row label="Ventana de llamada" value={callReady ? "Disponible" : "No disponible"} /></dl>
          </section>
          <section className="card-ink p-4" aria-labelledby="traceability-title">
            <div className="flex items-center gap-2"><Database className="h-4 w-4 text-accent" /><h2 id="traceability-title" className="text-sm font-semibold">Trazabilidad</h2></div>
            <dl className="mt-3"><DarkRow label="Proveedor" value={lead.provider || lead.source} /><DarkRow label="Búsqueda" value={lead.keyword} /><DarkRow label="Ubicación" value={lead.task_location || lead.location} />{lead.latitude && lead.longitude && <DarkRow label="Coordenadas" value={`${Number(lead.latitude).toFixed(5)}, ${Number(lead.longitude).toFixed(5)}`} />}<DarkRow label="Capturado" value={lead.created_at ? new Date(lead.created_at as string).toLocaleString("es-MX") : null} /></dl>
            <p className="mt-4 border-t border-white/10 pt-4 text-xs leading-5 text-ink-muted"><Globe2 className="mb-2 h-4 w-4" /> Confirma los datos de origen antes de iniciar contacto comercial.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}

function ScoreCard({ label, value }: { label: string; value: number }) {
  return <div className="border-b border-border p-3 last:border-b-0 sm:border-b-0 sm:border-r"><p className="eyebrow-muted">{label}</p><p className="mt-2 font-mono text-xl font-semibold tabular-nums">{value}</p><div className="mt-3 h-1 overflow-hidden bg-border"><div className="h-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div></div>;
}

function Metric({ label, value, icon: Icon }: { label: string; value: string; icon: typeof Gauge }) {
  return <div className="flex items-center gap-3 border-b border-border p-3 last:border-b-0 sm:border-b-0 sm:border-r"><Icon className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.8} /><div><p className="eyebrow-muted">{label}</p><p className="mt-1 text-sm font-semibold">{value}</p></div></div>;
}

const REASON_LABELS: Record<string, string> = {
  website_missing: "No tiene sitio web",
  website_unreachable: "Sitio inaccesible",
  website_slow: "Sitio lento",
  website_not_mobile: "No optimizado para móvil",
  website_no_https: "Sin HTTPS",
  website_basic_builder: "Constructor web básico",
  website_no_contact_form: "Sin formulario de contacto",
  website_low_visibility: "Baja visibilidad web",
  contact_phone: "Teléfono disponible",
  contact_email: "Email disponible",
  high_value_service: "Servicio de alto valor",
};

function reasonLabel(key: string): string {
  return REASON_LABELS[key] ?? key.replaceAll("_", " ");
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="border-t border-border py-3.5 first:border-t-0"><dt className="eyebrow-muted">{label}</dt><dd className="mt-1.5 text-sm">{value || "—"}</dd></div>;
}

function DarkRow({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="grid grid-cols-[8rem_1fr] gap-4 border-t border-white/10 py-3.5 first:border-t-0"><dt className="text-xs font-medium text-ink-muted">{label}</dt><dd className="break-words text-sm">{value || "—"}</dd></div>;
}
