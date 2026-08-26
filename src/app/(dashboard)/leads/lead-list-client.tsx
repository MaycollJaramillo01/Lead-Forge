"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ExternalLink,
  Gauge,
  Globe2,
  Languages,
  LoaderCircle,
  Lock,
  Mail,
  MapPin,
  PanelRightOpen,
  Phone,
  RotateCw,
  Star,
  X,
} from "lucide-react";
import { LeadScoreBadge } from "@/components/lead-score-badge";
import { InlineError, StatusBadge, TableSkeleton } from "@/components/operational-state";
import type { LeadPriority } from "@/lib/lead-enrichment";

export interface LeadListItem {
  id: string;
  name: string;
  category: string | null;
  city: string | null;
  region: string | null;
  postal_code: string | null;
  website: string | null;
  phone: string | null;
  phone_e164: string | null;
  owner_email: string | null;
  email_verification_status: "unverified" | "mx_valid" | "verified" | "risky" | "invalid";
  dnc_status: "not_checked" | "clear" | "matched" | "error";
  rating: number | null;
  reviews_count: number | null;
  page_speed_score: number | null;
  has_ssl: boolean | null;
  tech_stack: string[];
  pain_score: number;
  pain_signals: string[];
  recommended_service: string | null;
  priority: LeadPriority;
  enrichment_status: "pending" | "processing" | "completed" | "failed";
  language: "es" | "en";
  source: string | null;
  created_at: string | null;
}

interface EnrichResponse {
  enriched: number;
  failed: number;
  leads: Array<Partial<LeadListItem> & { id: string }>;
}

interface InspectorLead extends Partial<LeadListItem> {
  id: string;
  name?: string;
  location?: string | null;
  email?: string | null;
}

interface LeadDetailResponse {
  lead?: InspectorLead;
  error?: string;
}

function categoryLabel(category: string | null | undefined): string {
  return category?.split(" · ")[0]?.trim() || "Sin categoría";
}

function locationLabel(lead: Pick<LeadListItem, "city" | "region" | "postal_code">): string {
  return [lead.city, lead.region, lead.postal_code].filter(Boolean).join(", ") || "Ubicación no disponible";
}

function LanguageBadge({ language }: { language: LeadListItem["language"] }) {
  const spanish = language === "es";
  return (
    <span title="Idioma estimado a partir de señales públicas" className={spanish ? "badge-primary" : "badge-neutral"}>
      <Languages className="h-3 w-3" aria-hidden="true" />
      {spanish ? "ES" : "EN"}
    </span>
  );
}

function ContactReadiness({ lead }: { lead: LeadListItem }) {
  const emailReady = Boolean(lead.owner_email) && lead.email_verification_status === "verified";
  const callReady = Boolean(lead.phone_e164) && lead.dnc_status !== "matched";
  return (
    <div className="flex items-center gap-1.5" aria-label="Disponibilidad de contacto">
      <span className={`grid h-7 w-7 place-items-center rounded-sm border ${emailReady ? "border-success/35 bg-success-soft text-success" : "border-border bg-surface-sunken text-text-tertiary"}`} title={emailReady ? "Email verificado" : "Email no listo"}>
        <Mail className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
      <span className={`grid h-7 w-7 place-items-center rounded-sm border ${callReady ? "border-trace/35 bg-trace-soft text-trace" : "border-border bg-surface-sunken text-text-tertiary"}`} title={callReady ? "Teléfono disponible" : "Teléfono no listo"}>
        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    </div>
  );
}

function DigitalIndicators({ lead }: { lead: LeadListItem }) {
  const indicators = [
    { label: lead.website ? "Web" : "Sin web", active: Boolean(lead.website), icon: Globe2 },
    { label: lead.has_ssl == null ? "SSL?" : lead.has_ssl ? "SSL" : "Sin SSL", active: lead.has_ssl === true, icon: Lock },
    { label: lead.page_speed_score == null ? "Vel.?" : String(lead.page_speed_score), active: (lead.page_speed_score ?? 0) >= 70, icon: Gauge },
  ];
  return (
    <div className="flex flex-wrap gap-1">
      {indicators.map(({ label, active, icon: Icon }) => (
        <span key={label} className={`inline-flex h-6 items-center gap-1 rounded-sm border px-1.5 font-mono text-[10px] ${active ? "border-border-strong text-text-secondary" : "border-border text-text-tertiary"}`}>
          <Icon className="h-3 w-3" aria-hidden="true" /> {label}
        </span>
      ))}
    </div>
  );
}

function formatCapturedAt(value: string | null | undefined): string {
  if (!value) return "Sin fecha";
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return "Sin fecha";
  return new Intl.DateTimeFormat("es", { day: "2-digit", month: "short", year: "numeric" }).format(date);
}

export function LeadListClient({ initialLeads, detailQuery, view }: { initialLeads: LeadListItem[]; detailQuery: string; view: "grid" | "table" }) {
  const [leads, setLeads] = useState(initialLeads);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [isEnriching, setIsEnriching] = useState(false);
  const [notice, setNotice] = useState("");
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [inspectorLead, setInspectorLead] = useState<InspectorLead | null>(null);
  const [inspectorLoading, setInspectorLoading] = useState(false);
  const [inspectorError, setInspectorError] = useState("");
  const allSelected = leads.length > 0 && selected.size === leads.length;
  const selectedIds = useMemo(() => [...selected], [selected]);
  const inspectedIndex = inspectedId ? leads.findIndex((lead) => lead.id === inspectedId) : -1;

  const loadInspector = useCallback(async (id: string) => {
    setInspectedId(id);
    setInspectorLead(null);
    setInspectorError("");
    setInspectorLoading(true);
    try {
      const response = await fetch(`/api/leads/${id}${detailQuery}`);
      const payload = await response.json() as LeadDetailResponse;
      if (!response.ok || !payload.lead) throw new Error(payload.error ?? "No se pudo cargar el lead");
      setInspectorLead(payload.lead);
    } catch (error) {
      setInspectorError(error instanceof Error ? error.message : "No se pudo cargar el lead");
    } finally {
      setInspectorLoading(false);
    }
  }, [detailQuery]);

  useEffect(() => {
    if (!inspectedId) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setInspectedId(null);
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [inspectedId]);

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  async function enrichSelected() {
    if (!selectedIds.length || isEnriching) return;
    setIsEnriching(true);
    setNotice(`Enriqueciendo ${selectedIds.length} lead${selectedIds.length === 1 ? "" : "s"}…`);
    try {
      const response = await fetch("/api/leads/enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadIds: selectedIds }),
      });
      const payload = await response.json() as EnrichResponse & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "No se pudo completar el enriquecimiento");
      const updates = new Map(payload.leads.map((lead) => [String(lead.id), lead]));
      setLeads((current) => current.map((lead) => updates.has(lead.id) ? { ...lead, ...updates.get(lead.id), enrichment_status: "completed" } as LeadListItem : lead));
      setSelected(new Set());
      setNotice(`${payload.enriched} enriquecidos${payload.failed ? ` · ${payload.failed} con error` : ""}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "No se pudo completar el enriquecimiento");
    } finally {
      setIsEnriching(false);
    }
  }

  if (!leads.length) return null;

  return (
    <div className="space-y-3">
      <div className="sticky top-[3.75rem] z-20 flex min-h-12 flex-wrap items-center justify-between gap-2 border border-border bg-surface px-3 py-2 shadow-sm">
        <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-xs font-semibold text-text-secondary">
          <input type="checkbox" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(leads.map((lead) => lead.id)))} className="h-4 w-4" />
          {allSelected ? "Página seleccionada" : "Seleccionar página"}
          {selected.size > 0 && <span className="badge-primary">{selected.size}</span>}
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <p className="max-w-sm truncate text-xs text-text-tertiary" aria-live="polite">{notice}</p>
          <button type="button" onClick={enrichSelected} disabled={!selected.size || isEnriching} className="btn-primary h-8 min-h-8 px-3 text-xs">
            {isEnriching ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Check className="h-3.5 w-3.5" aria-hidden="true" />}
            {isEnriching ? "Enriqueciendo" : "Enriquecer selección"}
          </button>
        </div>
      </div>

      {view === "grid" ? (
        <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
          {leads.map((lead) => <LeadCard key={lead.id} lead={lead} checked={selected.has(lead.id)} active={inspectedId === lead.id} onToggle={() => toggle(lead.id)} onInspect={() => loadInspector(lead.id)} />)}
        </div>
      ) : (
        <>
          <div className="grid gap-2 md:hidden">
            {leads.map((lead) => <LeadCard key={lead.id} lead={lead} checked={selected.has(lead.id)} active={inspectedId === lead.id} onToggle={() => toggle(lead.id)} onInspect={() => loadInspector(lead.id)} />)}
          </div>
          <section className="data-panel hidden overflow-hidden md:block" aria-label="Resultados de Lead Explorer">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1120px] text-sm">
                <thead className="table-head">
                  <tr>
                    <th className="w-10 px-3 py-2"><span className="sr-only">Seleccionar</span></th>
                    <th className="px-3 py-2">Negocio</th>
                    <th className="w-32 px-3 py-2">Score</th>
                    <th className="px-3 py-2">Contexto</th>
                    <th className="w-28 px-3 py-2">Contacto</th>
                    <th className="w-36 px-3 py-2">Origen</th>
                    <th className="w-24 px-3 py-2 text-right"><span className="sr-only">Acciones</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {leads.map((lead) => (
                    <tr key={lead.id} className={`table-row group ${inspectedId === lead.id ? "bg-primary-soft" : ""}`}>
                      <td className="px-3 py-2.5 align-middle"><input type="checkbox" checked={selected.has(lead.id)} onChange={() => toggle(lead.id)} aria-label={`Seleccionar ${lead.name}`} className="h-4 w-4" /></td>
                      <td className="max-w-xs px-3 py-2.5 align-middle">
                        <div className="flex items-center gap-2"><button type="button" onClick={() => loadInspector(lead.id)} className="min-w-0 truncate text-left font-semibold text-foreground hover:text-primary">{lead.name}</button><LanguageBadge language={lead.language} /></div>
                        <p className="mt-0.5 truncate text-xs text-text-tertiary">{categoryLabel(lead.category)} · {locationLabel(lead)}</p>
                      </td>
                      <td className="px-3 py-2.5 align-middle"><LeadScoreBadge score={lead.pain_score} priority={lead.priority} compact /></td>
                      <td className="max-w-sm px-3 py-2.5 align-middle"><DigitalIndicators lead={lead} /><p className="mt-1 max-w-xs truncate text-xs text-text-tertiary">{lead.recommended_service || "Análisis pendiente"}</p></td>
                      <td className="px-3 py-2.5 align-middle"><ContactReadiness lead={lead} /></td>
                      <td className="px-3 py-2.5 align-middle"><p className="truncate font-mono text-[11px] text-text-secondary">{lead.source || "Sin fuente"}</p><p className="mt-0.5 text-[11px] text-text-tertiary">{formatCapturedAt(lead.created_at)}</p></td>
                      <td className="px-3 py-2.5 text-right align-middle"><button type="button" onClick={() => loadInspector(lead.id)} aria-label={`Inspeccionar ${lead.name}`} className="btn-ghost h-8 min-h-8 px-2 text-xs">Inspeccionar <PanelRightOpen className="h-3.5 w-3.5" /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {inspectedId && (
        <>
          <button type="button" aria-label="Cerrar inspector" className="fixed inset-0 z-40 bg-black/45 md:hidden" onClick={() => setInspectedId(null)} />
          <aside role="dialog" aria-modal="true" aria-labelledby="lead-inspector-title" className="fixed inset-0 z-50 flex flex-col border-l border-border bg-surface shadow-xl md:left-auto md:top-[3.75rem] md:w-[420px]">
            <header className="flex min-h-14 items-center justify-between gap-3 border-b border-border px-4">
              <div className="min-w-0"><p className="eyebrow-muted">Lead Inspector</p><h2 id="lead-inspector-title" className="truncate text-sm font-semibold">{inspectorLead?.name ?? leads[inspectedIndex]?.name ?? "Cargando lead"}</h2></div>
              <button type="button" autoFocus onClick={() => setInspectedId(null)} aria-label="Cerrar inspector" className="btn-icon"><X className="h-4 w-4" /></button>
            </header>

            <div className="flex-1 overflow-y-auto p-4">
              {inspectorLoading && <TableSkeleton rows={7} columns={1} />}
              {inspectorError && <InlineError title="No se pudo abrir el inspector" description={inspectorError} action={<button type="button" className="btn-secondary h-8 min-h-8 text-xs" onClick={() => loadInspector(inspectedId)}><RotateCw className="h-3.5 w-3.5" /> Reintentar</button>} />}
              {inspectorLead && <InspectorContent lead={inspectorLead} />}
            </div>

            <footer className="flex items-center justify-between gap-3 border-t border-border bg-surface-raised px-3 py-2.5">
              <div className="flex items-center gap-1">
                <button type="button" disabled={inspectedIndex <= 0} onClick={() => loadInspector(leads[inspectedIndex - 1].id)} aria-label="Lead anterior" className="btn-icon"><ArrowLeft className="h-4 w-4" /></button>
                <span className="font-mono text-[11px] text-text-tertiary">{inspectedIndex + 1}/{leads.length}</span>
                <button type="button" disabled={inspectedIndex < 0 || inspectedIndex >= leads.length - 1} onClick={() => loadInspector(leads[inspectedIndex + 1].id)} aria-label="Lead siguiente" className="btn-icon"><ArrowRight className="h-4 w-4" /></button>
              </div>
              <Link href={`/leads/${inspectedId}${detailQuery}`} className="btn-primary h-9 min-h-9 text-xs">Abrir dossier <ExternalLink className="h-3.5 w-3.5" /></Link>
            </footer>
          </aside>
        </>
      )}
    </div>
  );
}

function InspectorContent({ lead }: { lead: InspectorLead }) {
  const priority = ["critical", "high", "medium", "low"].includes(String(lead.priority)) ? lead.priority as LeadPriority : "low";
  const signals = Array.isArray(lead.pain_signals) ? lead.pain_signals : [];
  const place = [lead.city, lead.region, lead.postal_code].filter(Boolean).join(", ") || lead.location || "Ubicación no disponible";
  return (
    <div className="space-y-5">
      <section className="border-b border-border pb-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0"><h3 className="font-display text-xl leading-tight">{lead.name || "Lead sin nombre"}</h3><p className="mt-1 text-sm text-text-secondary">{categoryLabel(lead.category)}</p></div>
          <LeadScoreBadge score={Number(lead.pain_score ?? 0)} priority={priority} compact />
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-text-tertiary"><MapPin className="h-3.5 w-3.5" /> {place}</p>
      </section>

      <section aria-labelledby="inspector-contact-title">
        <h3 id="inspector-contact-title" className="eyebrow-muted">Canales verificados</h3>
        <dl className="mt-2 divide-y divide-border border-y border-border">
          <InspectorRow label="Email" value={lead.owner_email || lead.email || "No disponible"} mono />
          <InspectorRow label="Teléfono" value={lead.phone_e164 || lead.phone || "No disponible"} mono />
          <InspectorRow label="Sitio web" value={lead.website || "No disponible"} />
        </dl>
      </section>

      <section aria-labelledby="inspector-analysis-title">
        <div className="flex items-center justify-between gap-3"><h3 id="inspector-analysis-title" className="eyebrow-muted">Lectura operativa</h3><StatusBadge tone={lead.enrichment_status === "completed" ? "success" : lead.enrichment_status === "failed" ? "danger" : "neutral"} label={lead.enrichment_status === "completed" ? "Enriquecido" : lead.enrichment_status === "failed" ? "Con error" : "Pendiente"} /></div>
        <dl className="mt-2 divide-y divide-border border-y border-border">
          <InspectorRow label="Servicio" value={lead.recommended_service || "Sin recomendación"} />
          <InspectorRow label="Fuente" value={lead.source || "Sin fuente"} mono />
          <InspectorRow label="Capturado" value={formatCapturedAt(lead.created_at)} />
        </dl>
      </section>

      <section aria-labelledby="inspector-signals-title">
        <h3 id="inspector-signals-title" className="eyebrow-muted">Señales detectadas</h3>
        {signals.length ? <ul className="mt-2 divide-y divide-border border-y border-border">{signals.map((signal, index) => <li key={`${signal}-${index}`} className="py-2.5 text-xs leading-5 text-text-secondary">{signal}</li>)}</ul> : <p className="mt-2 border border-dashed border-border p-3 text-xs text-text-tertiary">Aún no hay señales registradas para este lead.</p>}
      </section>

      {lead.rating != null && <p className="inline-flex items-center gap-1 text-xs text-text-secondary"><Star className="h-3.5 w-3.5 fill-warning text-warning" /> {lead.rating} · {lead.reviews_count ?? 0} reseñas</p>}
    </div>
  );
}

function InspectorRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-3 py-2.5"><dt className="text-xs text-text-tertiary">{label}</dt><dd className={`break-words text-right text-xs text-text-secondary ${mono ? "font-mono" : ""}`}>{value}</dd></div>;
}

function LeadCard({ lead, checked, active, onToggle, onInspect }: { lead: LeadListItem; checked: boolean; active: boolean; onToggle: () => void; onInspect: () => void }) {
  return (
    <article className={`data-panel p-3 ${active ? "border-primary/50 bg-primary-soft" : ""}`}>
      <div className="flex items-start gap-3">
        <input type="checkbox" checked={checked} onChange={onToggle} aria-label={`Seleccionar ${lead.name}`} className="mt-1 h-4 w-4 shrink-0" />
        <div className="min-w-0 flex-1"><div className="flex items-start gap-2"><h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{lead.name}</h2><LanguageBadge language={lead.language} /></div><p className="mt-1 truncate text-xs text-text-tertiary">{categoryLabel(lead.category)} · {locationLabel(lead)}</p></div>
        <LeadScoreBadge score={lead.pain_score} priority={lead.priority} compact />
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 border-y border-border py-2"><DigitalIndicators lead={lead} /><ContactReadiness lead={lead} /></div>
      <div className="mt-3 flex items-center justify-between gap-3"><p className="min-w-0 truncate text-xs text-text-secondary">{lead.recommended_service || "Análisis pendiente"}</p><button type="button" onClick={onInspect} className="btn-secondary h-8 min-h-8 px-2.5 text-xs">Inspeccionar <PanelRightOpen className="h-3.5 w-3.5" /></button></div>
    </article>
  );
}
