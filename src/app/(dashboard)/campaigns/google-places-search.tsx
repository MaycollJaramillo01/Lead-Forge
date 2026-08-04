"use client";

import Link from "next/link";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  AtSign,
  Check,
  CheckCircle2,
  ChevronRight,
  Database,
  Gauge,
  LoaderCircle,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { INDUSTRIES } from "@/lib/industry/map";
import type { MarketRecommendation } from "@/lib/markets/recommendations";
import { useTaskPolling } from "./task-polling";

interface PlaceResult {
  source_id: string;
  business_name: string;
  category: string;
  address: string;
  phone: string;
  website: string;
  raw_tags: { googleMapsUri?: string };
}

interface SearchError {
  title: string;
  message: string;
}

interface SavedSearch {
  taskId: string;
  status: "queued" | "running" | "completed" | "error";
  leadsCount: number;
}

interface EnrichedLead {
  id: string;
  name: string;
  website?: string;
  phone?: string;
  owner_email?: string;
  owner_name?: string;
  owner_position?: string;
  page_speed_score?: number;
  page_speed_issues: string[];
  has_ssl?: boolean;
  tech_stack: string[];
  pain_score: number;
  pain_signals: string[];
  recommended_service: string;
  priority: "critical" | "high" | "medium" | "low";
  cached?: boolean;
}

interface EnrichmentState {
  taskId: string;
  status: "processing" | "completed" | "error";
  leads: EnrichedLead[];
  failed: number;
  message?: string;
}

interface ApiPayload {
  taskId?: unknown;
  error?: unknown;
  code?: string;
  results?: PlaceResult[];
  enriched?: number;
  failed?: number;
  leads?: EnrichedLead[];
  failures?: Array<{ id: string; error: string }>;
  selection?: { selected: number; requested: number; minOpportunityScore: number };
}

async function postJson(url: string, body: Record<string, unknown>) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({})) as ApiPayload;
  return { response, data };
}

function friendlyError(value: unknown, code?: string): SearchError {
  const message = value instanceof Error ? value.message : String(value);
  if (code === "GOOGLE_PLACES_KEY_RESTRICTED" || /referer|API_KEY_HTTP_REFERRER_BLOCKED/i.test(message)) {
    return {
      title: "Google bloqueó la llave actual",
      message:
        "Configura una clave exclusiva de servidor, limitada a Places API (New) y restringida por IP cuando tu infraestructura tenga una IP de salida estable.",
    };
  }
  if (code === "GOOGLE_PLACES_NOT_CONFIGURED" || /GOOGLE_PLACES_API_KEY|no está configurado/i.test(message)) {
    return {
      title: "Falta conectar Google Places",
      message: "Configura una clave de servidor para activar esta búsqueda.",
    };
  }
  if (code === "GOOGLE_PLACES_BILLING_REQUIRED" || /billing|facturación/i.test(message)) {
    return {
      title: "Google requiere facturación activa",
      message: "Activa la facturación del proyecto de Google Cloud y vuelve a intentar.",
    };
  }
  if (code === "GOOGLE_PLACES_BUDGET_REACHED" || /safety limit|límite mensual/i.test(message)) {
    return {
      title: "Límite mensual alcanzado",
      message: "LeadForge pausó Google Places para evitar cargos adicionales.",
    };
  }
  return { title: "No pudimos completar la búsqueda", message };
}

export function GooglePlacesSearch({
  markets,
}: {
  markets: MarketRecommendation[];
}) {
  const startTaskPolling = useTaskPolling();
  const activeTaskId = useRef<string | null>(null);
  const enrichmentTaskIds = useRef(new Set<string>());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<SearchError | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedSearch, setSavedSearch] = useState<SavedSearch | null>(null);
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [manualLocation, setManualLocation] = useState(false);
  const [autoEnrich, setAutoEnrich] = useState(true);
  const [enrichment, setEnrichment] = useState<EnrichmentState | null>(null);
  const [selectedKey, setSelectedKey] = useState(markets[0]?.key ?? "");

  const selectedMarket = useMemo(
    () => markets.find((market) => market.key === selectedKey) ?? markets[0],
    [markets, selectedKey],
  );

  const enrichSavedTask = useCallback(async (taskId: string, retry = false) => {
    if (enrichmentTaskIds.current.has(taskId) && !retry) return;
    enrichmentTaskIds.current.add(taskId);
    setEnrichment({ taskId, status: "processing", leads: [], failed: 0 });

    try {
      const { response, data } = await postJson("/api/leads/enrich", {
        taskId,
        limit: 5,
        minOpportunityScore: 70,
      });
      if (!response.ok) throw new Error(String(data.error ?? "No se pudo enriquecer el lote"));

      const selected = Number(data.selection?.selected ?? 0);
      const leads = data.leads ?? [];
      setEnrichment({
        taskId,
        status: "completed",
        leads,
        failed: Number(data.failed ?? 0),
        message: selected === 0
          ? "Este lote no tiene candidatos con oportunidad 70–100."
          : leads.length === 0
            ? "No se pudo completar el análisis de los candidatos seleccionados."
            : undefined,
      });
    } catch (cause) {
      setEnrichment({
        taskId,
        status: "error",
        leads: [],
        failed: 0,
        message: cause instanceof Error ? cause.message : String(cause),
      });
    }
  }, []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setSaveError(null);
    setSavedSearch(null);
    setEnrichment(null);
    activeTaskId.current = null;
    setResults([]);
    setHasSearched(false);

    const form = new FormData(event.currentTarget);
    const body = {
      industry: String(form.get("industry") ?? "").trim(),
      city: manualLocation
        ? String(form.get("city") ?? "").trim()
        : selectedMarket?.city ?? "",
      state: manualLocation
        ? String(form.get("state") ?? "").trim().toUpperCase()
        : selectedMarket?.state ?? "",
      zip: manualLocation ? String(form.get("zip") ?? "").trim() : "",
    };

    const requestBody = Object.fromEntries(
      Object.entries(body).filter(([, value]) => value),
    );

    try {
      const [persistentResult, googleResult] = await Promise.allSettled([
        postJson("/api/campaigns", {
          ...requestBody,
          provider: "overpass",
          requirePhone: true,
        }),
        postJson("/api/google-places/search", requestBody),
      ]);

      if (persistentResult.status === "fulfilled") {
        const { response, data } = persistentResult.value;
        if (response.ok && data.taskId) {
          const taskId = String(data.taskId);
          activeTaskId.current = taskId;
          setSavedSearch({ taskId, status: "queued", leadsCount: 0 });
          startTaskPolling(taskId, (task) => {
            if (activeTaskId.current !== taskId) return;
            const leadsCount = Number(task.leads_count ?? 0);
            setSavedSearch({ taskId, status: task.status, leadsCount });
            if (task.status === "error") {
              setSaveError(task.review_reason ?? "La búsqueda permanente falló después de reintentar.");
            }
            if (task.status === "completed" && leadsCount > 0 && autoEnrich) {
              void enrichSavedTask(taskId);
            }
          }, (cause) => {
            if (activeTaskId.current !== taskId) return;
            setSaveError(cause instanceof Error ? cause.message : String(cause));
          });
        } else {
          setSaveError(String(data.error ?? "No se pudo iniciar la búsqueda permanente."));
        }
      } else {
        setSaveError(
          persistentResult.reason instanceof Error
            ? persistentResult.reason.message
            : String(persistentResult.reason),
        );
      }

      if (googleResult.status === "fulfilled") {
        const { response, data } = googleResult.value;
        if (!response.ok) {
          setError(friendlyError(data.error ?? "No se pudo consultar Google Places", data.code));
        } else {
          setResults(data.results ?? []);
          setHasSearched(true);
        }
      } else {
        setError(friendlyError(googleResult.reason));
      }
    } catch (cause) {
      setError(friendlyError(cause));
      setSaveError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }

  if (!selectedMarket) {
    return <p className="text-sm text-muted-foreground">No hay mercados configurados.</p>;
  }

  return (
    <section>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)]">
        <article className="relative overflow-hidden rounded-2xl border border-primary/15 bg-primary-soft p-5 sm:p-6">
          <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-accent/20 blur-3xl" />
          <div className="relative">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="flex items-center gap-2 text-2xs font-semibold uppercase tracking-[0.14em] text-primary">
                  <TrendingUp className="h-4 w-4" strokeWidth={1.8} /> Mejor siguiente mercado
                </p>
                <h2 className="mt-3 text-balance font-display text-[1.875rem] leading-tight tracking-[-0.03em] sm:text-[2.25rem]">
                  {selectedMarket.city}, <span className="text-primary">{selectedMarket.state}</span>
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  {selectedMarket.evidence === "live"
                    ? "Recomendación calculada con los datos actuales de LeadForge."
                    : "Punto de partida mientras LeadForge reúne historial local."}
                </p>
              </div>
              <div className="min-w-24 border-l border-primary/20 pl-4 text-right">
                <p className="metric">{selectedMarket.score}</p>
                <p className="mt-1 eyebrow-muted">oportunidad</p>
              </div>
            </div>

            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              {selectedMarket.reasons.slice(0, 4).map((reason) => (
                <p key={reason} className="flex items-start gap-2 text-sm leading-5 text-foreground/80">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={2} /> {reason}
                </p>
              ))}
            </div>
          </div>
        </article>

        <aside className="card-ink p-5 sm:p-6">
          <p className="text-2xs font-semibold uppercase tracking-[0.14em] text-accent">Siguientes opciones</p>
          <div className="mt-4 divide-y divide-white/10">
            {markets.slice(0, 4).map((market) => (
              <button
                key={market.key}
                type="button"
                onClick={() => {
                  setSelectedKey(market.key);
                  setManualLocation(false);
                }}
                className="group flex min-h-14 w-full items-center gap-3 py-3 text-left"
              >
                <span className="w-6 font-mono text-xs text-ink-muted">{String(market.rank).padStart(2, "0")}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{market.city}, {market.state}</span>
                  <span className="mt-0.5 block text-xs text-ink-muted">Índice {market.score}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-ink-muted transition-transform duration-fast group-hover:translate-x-0.5 group-hover:text-accent" />
              </button>
            ))}
          </div>
        </aside>
      </div>

      <form onSubmit={onSubmit} className="card mt-4 p-4 sm:p-5">
        <div className="grid gap-4 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
          <label>
            <span className="label">¿Qué servicio quieres vender?</span>
            <select name="industry" required className="input">
              {INDUSTRIES.map((industry) => (
                <option key={industry.slug} value={industry.slug}>{industry.name}</option>
              ))}
            </select>
          </label>

          {manualLocation ? (
            <div className="grid grid-cols-[1fr_5rem_6.5rem] gap-2">
              <label><span className="label">Ciudad</span><input name="city" required placeholder="Houston" className="input" /></label>
              <label><span className="label">Estado</span><input name="state" required placeholder="TX" maxLength={2} className="input uppercase" /></label>
              <label><span className="label">ZIP</span><input name="zip" placeholder="77002" inputMode="numeric" className="input" /></label>
            </div>
          ) : (
            <label>
              <span className="label">Mercado recomendado</span>
              <select value={selectedKey} onChange={(event) => setSelectedKey(event.target.value)} className="input">
                {markets.map((market) => (
                  <option key={market.key} value={market.key}>#{market.rank} · {market.city}, {market.state} · índice {market.score}</option>
                ))}
              </select>
            </label>
          )}

          <button disabled={loading} className="btn-primary">
            <Search className="h-4 w-4" strokeWidth={1.8} />
            {loading ? "Buscando negocios…" : "Buscar negocios"}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
          <button type="button" onClick={() => setManualLocation((value) => !value)} className="inline-flex min-h-9 items-center gap-1 font-semibold text-foreground hover:text-primary">
            <MapPin className="h-3.5 w-3.5" /> {manualLocation ? "Usar recomendación" : "Buscar otra ciudad"}
          </button>
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 text-foreground transition-colors duration-fast hover:bg-muted/70">
            <input
              type="checkbox"
              checked={autoEnrich}
              onChange={(event) => setAutoEnrich(event.target.checked)}
              className="h-4 w-4 rounded border-border"
            />
            <span>
              Analizar top 5 con Hunter + PageSpeed
              <span className="ml-1 font-normal text-muted-foreground">· caché 7 días</span>
            </span>
          </label>
        </div>
        <p className="mt-2 text-right text-2xs leading-5 text-muted-foreground">
          Google Maps se consulta en vivo. El análisis usa únicamente el lote permitido y guardado por LeadForge.
        </p>
      </form>

      {(savedSearch || saveError) && (
        <div
          role={saveError ? "alert" : "status"}
          aria-live="polite"
          className={`mt-4 rounded-2xl border p-4 sm:p-5 ${
            saveError
              ? "border-danger/25 bg-danger-soft text-danger-foreground"
              : "border-primary/15 bg-primary-soft text-foreground"
          }`}
        >
          <div className="flex items-start gap-3">
            <Database className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.8} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                {saveError
                  ? "No se pudo completar el lote permanente"
                  : savedSearch?.status === "completed"
                    ? savedSearch.leadsCount > 0
                      ? `${savedSearch.leadsCount} leads guardados; preparando los mejores para contacto`
                      : "La búsqueda terminó sin teléfonos públicos verificables"
                    : savedSearch?.status === "running"
                      ? "Verificando teléfonos y priorizando oportunidades…"
                      : "Búsqueda permanente en cola…"}
              </p>
              {saveError && <p className="mt-1 text-sm opacity-75">{saveError}</p>}
              {savedSearch && (
                <div className="mt-4 grid gap-2 sm:grid-cols-3">
                  <div className="flex min-h-14 items-center gap-2 rounded-lg border border-primary/10 bg-surface px-3 py-2">
                    {savedSearch.status === "completed"
                      ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                      : <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-primary motion-reduce:animate-none" />}
                    <span><span className="block text-xs font-semibold">1. Guardar lote</span><span className="text-2xs text-muted-foreground">Nombre + teléfono</span></span>
                  </div>
                  <div className="flex min-h-14 items-center gap-2 rounded-lg border border-primary/10 bg-surface px-3 py-2">
                    {enrichment?.taskId === savedSearch.taskId && enrichment.status === "processing"
                      ? <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-primary motion-reduce:animate-none" />
                      : enrichment?.taskId === savedSearch.taskId && enrichment.status === "completed"
                        ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                        : <Gauge className="h-4 w-4 shrink-0 text-muted-foreground" />}
                    <span><span className="block text-xs font-semibold">2. Dolor digital</span><span className="text-2xs text-muted-foreground">PageSpeed + auditoría</span></span>
                  </div>
                  <div className="flex min-h-14 items-center gap-2 rounded-lg border border-primary/10 bg-surface px-3 py-2">
                    {enrichment?.taskId === savedSearch.taskId && enrichment.status === "completed"
                      ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                      : <AtSign className="h-4 w-4 shrink-0 text-muted-foreground" />}
                    <span><span className="block text-xs font-semibold">3. Contacto directo</span><span className="text-2xs text-muted-foreground">Hunter, si hay dominio</span></span>
                  </div>
                </div>
              )}

              {savedSearch?.status === "completed" && savedSearch.leadsCount > 0 && !enrichment && !autoEnrich && (
                <button
                  type="button"
                  onClick={() => void enrichSavedTask(savedSearch.taskId)}
                  className="btn-primary mt-4"
                >
                  <ShieldCheck className="h-4 w-4" /> Analizar top 5 ahora
                </button>
              )}
              {enrichment && savedSearch && enrichment.taskId === savedSearch.taskId && enrichment.status === "error" && (
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <p className="text-xs text-danger-foreground">{enrichment.message}</p>
                  <button
                    type="button"
                    onClick={() => void enrichSavedTask(savedSearch.taskId, true)}
                    className="btn-secondary"
                  >
                    <RefreshCw className="h-4 w-4" /> Reintentar análisis
                  </button>
                </div>
              )}

              {savedSearch && (
                <p className="mt-4 text-xs leading-5 text-muted-foreground">
                  <strong className="text-foreground">Score alto = llama primero:</strong> indica más dolor y una oferta más clara. <Link
                    href={`/leads?task=${encodeURIComponent(savedSearch.taskId)}`}
                    className="font-semibold text-primary underline underline-offset-4"
                  >
                    Abrir lote guardado
                  </Link>{" · "}<a
                    href="https://www.openstreetmap.org/copyright"
                    target="_blank"
                    rel="noreferrer"
                    className="underline underline-offset-4"
                  >
                    © OpenStreetMap contributors
                  </a>
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {enrichment?.status === "completed" && (
        <section className="mt-6" aria-labelledby="enriched-leads-title">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">Listos para trabajar</p>
              <h3 id="enriched-leads-title" className="mt-1 font-display text-xl tracking-[-0.02em]">
                {enrichment.leads.length > 0
                  ? `${enrichment.leads.length} candidatos analizados`
                  : "Sin candidatos 70–100 en este lote"}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Prioriza el dolor alto; Hunter confirma a quién escribir cuando existe un dominio público.
              </p>
            </div>
            <Link
              href={`/leads?task=${encodeURIComponent(enrichment.taskId)}&minPainScore=70`}
              className="btn-secondary"
            >
              Ver todos los 70+ <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>

          {enrichment.message && (
            <p className="mt-4 rounded-xl border border-dashed border-border bg-muted/40 px-4 py-5 text-sm text-muted-foreground">
              {enrichment.message}
            </p>
          )}

          {enrichment.leads.length > 0 && (
            <div className="mt-4 grid gap-3 xl:grid-cols-2">
              {enrichment.leads.map((lead) => (
                <article key={lead.id} className="card p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="truncate font-display text-base tracking-[-0.02em]">{lead.name}</h4>
                        {lead.cached && <span className="badge-neutral">Caché</span>}
                      </div>
                      <p className="mt-1 text-xs font-medium text-primary">{lead.recommended_service}</p>
                    </div>
                    <div className={`shrink-0 rounded-lg px-3 py-2 text-right ${lead.pain_score >= 70 ? "bg-danger text-white" : lead.pain_score >= 50 ? "bg-warning-soft text-warning-foreground" : "bg-muted text-muted-foreground"}`}>
                      <span className="block font-mono text-xl font-semibold leading-none tabular-nums">{lead.pain_score}</span>
                      <span className="mt-1 block text-[9px] font-semibold uppercase tracking-[0.08em] opacity-75">dolor</span>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <div className="card-sunken px-3 py-2.5">
                      <span className="block text-2xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">PageSpeed</span>
                      <span className="mt-1 block font-mono text-sm font-semibold">{lead.page_speed_score ?? "—"}/100</span>
                    </div>
                    <div className="card-sunken px-3 py-2.5">
                      <span className="block text-2xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">SSL</span>
                      <span className="mt-1 block text-sm font-semibold">{lead.has_ssl === true ? "Activo" : lead.has_ssl === false ? "Falta" : "Sin web"}</span>
                    </div>
                    <div className="card-sunken col-span-2 px-3 py-2.5 sm:col-span-1">
                      <span className="block text-2xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">Hunter</span>
                      <span className="mt-1 block truncate text-sm font-semibold">{lead.owner_email ? "Contacto" : "No hallado"}</span>
                    </div>
                  </div>

                  {lead.pain_signals.length > 0 && (
                    <ul className="mt-4 space-y-1.5">
                      {lead.pain_signals.slice(0, 3).map((signal) => (
                        <li key={signal} className="flex items-start gap-2 text-xs leading-5 text-muted-foreground">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" /> {signal}
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                    {lead.owner_email && (
                      <a href={`mailto:${lead.owner_email}`} className="btn-primary">
                        <AtSign className="h-4 w-4" /> {lead.owner_name || lead.owner_email}
                      </a>
                    )}
                    {lead.phone && (
                      <a href={`tel:${lead.phone}`} className="btn-secondary">
                        <Phone className="h-4 w-4" /> Llamar
                      </a>
                    )}
                    <Link href={`/leads/${lead.id}?task=${encodeURIComponent(enrichment.taskId)}`} className="btn-ghost ml-auto text-primary">
                      Ver diagnóstico <ChevronRight className="h-4 w-4" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}

          {enrichment.failed > 0 && (
            <p className="mt-3 text-xs text-warning-foreground">
              {enrichment.failed} candidato{enrichment.failed === 1 ? "" : "s"} no pudo completarse; puedes reintentar sin repetir los resultados guardados en caché.
            </p>
          )}
        </section>
      )}

      {error && (
        <div role="alert" className="alert-warning mt-4">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} />
          <div>
            <p className="font-semibold">{error.title}</p>
            <p className="mt-1 max-w-3xl">{error.message}</p>
          </div>
        </div>
      )}

      {hasSearched && results.length === 0 && (
        <div className="mt-5 rounded-2xl border border-dashed border-border px-6 py-10 text-center">
          <p className="section-title">No aparecieron coincidencias.</p>
          <p className="mt-2 text-sm text-muted-foreground">Prueba el siguiente mercado recomendado o una industria más amplia.</p>
        </div>
      )}

      {results.length > 0 && (
        <div className="mt-6">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-display text-xl tracking-[-0.02em]">{results.length} negocios para revisar</p>
              <p className="mt-1 text-sm text-muted-foreground">Primero aparecen los que combinan dolor digital y contacto disponible.</p>
            </div>
            <span translate="no" className="text-xs text-muted-foreground">Google Maps</span>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {results.map((place) => (
              <article key={place.source_id} className="card p-4 transition-colors duration-fast hover:border-primary/40">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">{place.business_name}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{place.category}</p>
                  </div>
                  {!place.website && <span className="badge-warning shrink-0">Sin sitio</span>}
                </div>
                <p className="mt-3 text-xs leading-5 text-muted-foreground">{place.address}</p>
                <div className="mt-4 flex flex-wrap gap-3 text-xs font-semibold">
                  {place.phone && <a href={`tel:${place.phone}`} className="text-primary hover:text-foreground">{place.phone}</a>}
                  {place.website && <a href={place.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:text-foreground">Sitio <ArrowUpRight className="h-3.5 w-3.5" /></a>}
                  {place.raw_tags.googleMapsUri && <a href={place.raw_tags.googleMapsUri} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:text-foreground">Maps <ArrowUpRight className="h-3.5 w-3.5" /></a>}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
