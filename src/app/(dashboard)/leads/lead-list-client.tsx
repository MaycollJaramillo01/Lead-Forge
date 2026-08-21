"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Gauge, Globe2, Languages, LoaderCircle, Lock, Mail, Megaphone, Star } from "lucide-react";
import { LeadScoreBadge } from "@/components/lead-score-badge";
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
}

interface EnrichResponse {
  enriched: number;
  failed: number;
  leads: Array<Partial<LeadListItem> & { id: string }>;
}

function DigitalIndicators({ lead }: { lead: LeadListItem }) {
  const indicators = [
    { label: lead.website ? "Web disponible" : "Sin web", ok: Boolean(lead.website), icon: Globe2 },
    { label: lead.has_ssl == null ? "SSL sin revisar" : lead.has_ssl ? "SSL activo" : "Sin SSL", ok: lead.has_ssl === true, icon: Lock },
    { label: lead.page_speed_score == null ? "Velocidad sin medir" : `Velocidad ${lead.page_speed_score}/100`, ok: (lead.page_speed_score ?? 0) >= 70, icon: Gauge },
    { label: lead.email_verification_status === "verified" ? "Email verificado" : lead.owner_email ? `Email ${lead.email_verification_status}` : "Sin email directo", ok: lead.email_verification_status === "verified", icon: Mail },
  ];
  return (
    <div className="flex flex-wrap gap-1.5">
      {indicators.map(({ label, ok, icon: Icon }) => (
        <span key={label} title={label} className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-2xs font-semibold ${ok ? "bg-success-soft text-success-foreground" : "bg-muted text-muted-foreground"}`}>
          <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {label}
        </span>
      ))}
    </div>
  );
}

function categoryLabel(category: string | null): string {
  return category?.split(" · ")[0]?.trim() || "Sin categoría";
}

function LanguageBadge({ language }: { language: LeadListItem["language"] }) {
  const spanish = language === "es";
  return (
    <span
      title="Idioma estimado a partir de señales públicas"
      className={spanish ? "badge-primary shrink-0" : "badge-neutral shrink-0"}
    >
      <Languages className="h-3 w-3" aria-hidden="true" />
      {spanish ? "Español" : "Inglés"}
    </span>
  );
}

export function LeadListClient({ initialLeads, detailQuery, view }: { initialLeads: LeadListItem[]; detailQuery: string; view: "grid" | "table" }) {
  const [leads, setLeads] = useState(initialLeads);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [isEnriching, setIsEnriching] = useState(false);
  const [notice, setNotice] = useState("");
  const allSelected = leads.length > 0 && selected.size === leads.length;
  const selectedIds = useMemo(() => [...selected], [selected]);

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
    <div className="space-y-4">
      <div className="sticky top-[4.25rem] z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface/95 p-2.5 shadow-sm backdrop-blur-lg">
        <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 px-2 text-sm font-medium">
          <input type="checkbox" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(leads.map((lead) => lead.id)))} className="h-4 w-4" />
          {allSelected ? "Página seleccionada" : "Seleccionar página"}
          {selected.size > 0 && <span className="badge-primary">{selected.size}</span>}
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-xs text-muted-foreground" aria-live="polite">{notice}</p>
          <button type="button" onClick={enrichSelected} disabled={!selected.size || isEnriching} className="btn-primary">
            {isEnriching ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
            {isEnriching ? "Enriqueciendo" : "Enriquecer seleccionados"}
          </button>
        </div>
      </div>

      {view === "grid" ? (
        <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {leads.map((lead) => <LeadCard key={lead.id} lead={lead} detailQuery={detailQuery} checked={selected.has(lead.id)} onToggle={() => toggle(lead.id)} />)}
        </div>
      ) : (
        <>
        <div className="grid gap-3 md:hidden">
          {leads.map((lead) => <LeadCard key={lead.id} lead={lead} detailQuery={detailQuery} checked={selected.has(lead.id)} onToggle={() => toggle(lead.id)} />)}
        </div>
        <section className="card hidden overflow-hidden md:block">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1180px] text-sm">
              <thead className="table-head">
                <tr><th className="px-4 py-2.5"><span className="sr-only">Seleccionar</span></th><th className="px-4 py-2.5">Negocio</th><th className="px-4 py-2.5">Dolor</th><th className="px-4 py-2.5">Señales digitales</th><th className="px-4 py-2.5">Contacto</th><th className="px-4 py-2.5">Servicio</th><th className="px-4 py-2.5"><span className="sr-only">Acciones</span></th></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {leads.map((lead) => (
                  <tr key={lead.id} className="group transition-colors duration-fast hover:bg-muted/40">
                    <td className="px-4 py-4 align-top"><input type="checkbox" checked={selected.has(lead.id)} onChange={() => toggle(lead.id)} aria-label={`Seleccionar ${lead.name}`} className="mt-1.5 h-4 w-4" /></td>
                    <td className="max-w-xs px-4 py-4 align-top"><div className="flex items-start gap-2"><Link href={`/leads/${lead.id}${detailQuery}`} className="min-w-0 flex-1 font-semibold group-hover:text-primary">{lead.name}</Link><LanguageBadge language={lead.language} /></div><p className="mt-1 text-xs text-muted-foreground">{[lead.city, lead.region].filter(Boolean).join(", ") || "Ubicación no disponible"}</p><p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{categoryLabel(lead.category)}</p></td>
                    <td className="px-4 py-4 align-top"><LeadScoreBadge score={lead.pain_score} priority={lead.priority} compact /></td>
                    <td className="max-w-sm px-4 py-4 align-top"><DigitalIndicators lead={lead} />{lead.tech_stack.length > 0 && <p className="mt-2 text-2xs text-muted-foreground">{lead.tech_stack.slice(0, 3).join(" · ")}</p>}</td>
                    <td className="px-4 py-4 align-top"><p className="font-mono text-xs">{lead.owner_email || lead.phone || "Sin contacto directo"}</p>{lead.rating != null && <p className="mt-2 inline-flex items-center gap-1 text-xs"><Star className="h-3.5 w-3.5 fill-warning text-warning" /> {lead.rating} ({lead.reviews_count ?? 0})</p>}</td>
                    <td className="max-w-xs px-4 py-4 align-top text-xs font-medium">{lead.recommended_service || "Pendiente de enriquecer"}</td>
                    <td className="px-4 py-4 text-right align-top"><Link href={`/leads/${lead.id}${detailQuery}`} aria-label={`Ver detalle de ${lead.name}`} className="inline-grid h-9 w-9 place-items-center rounded-lg border border-border text-muted-foreground hover:border-primary hover:text-primary"><ArrowRight className="h-4 w-4" /></Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        </>
      )}
    </div>
  );
}

function LeadCard({ lead, detailQuery, checked, onToggle }: { lead: LeadListItem; detailQuery: string; checked: boolean; onToggle: () => void }) {
  return (
    <article className="card p-4 transition-all duration-fast hover:-translate-y-0.5 hover:border-border-strong hover:shadow-md focus-within:border-primary/40">
      <div className="flex items-start gap-3">
        <input type="checkbox" checked={checked} onChange={onToggle} aria-label={`Seleccionar ${lead.name}`} className="mt-1.5 h-4 w-4 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <h2 className="min-w-0 flex-1 truncate font-display text-base tracking-[-0.015em]">{lead.name}</h2>
            <LanguageBadge language={lead.language} />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{[lead.city, lead.region].filter(Boolean).join(", ") || "Ubicación no disponible"}</p>
          <p className="mt-1 truncate text-xs text-muted-foreground">{categoryLabel(lead.category)}</p>
        </div>
      </div>
      <div className="mt-4"><LeadScoreBadge score={lead.pain_score} priority={lead.priority} compact /></div>
      <div className="mt-4"><DigitalIndicators lead={lead} /></div>
      <p className="mt-4 text-sm font-medium">{lead.recommended_service || "Enriquecimiento pendiente"}</p>
      {lead.pain_signals.length > 0 && <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">{lead.pain_signals.slice(0, 2).join(" · ")}</p>}
      <div className="mt-5 grid grid-cols-2 gap-2 border-t border-border pt-4">
        <Link href={`/leads/${lead.id}${detailQuery}`} className="btn-primary">Ver detalle <ArrowRight className="h-4 w-4" /></Link>
        <button type="button" disabled title="Disponible en la Fase 2" className="btn-secondary"><Megaphone className="h-4 w-4" /> Campaña</button>
      </div>
    </article>
  );
}
