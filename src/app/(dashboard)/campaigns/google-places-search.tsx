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
        <article className="relative overflow-hidden rounded-[1.2rem] bg-[#e9f0df] p-5 sm:p-7">
          <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[#b8d49d]/35 blur-3xl" />
          <div className="relative">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.09em] text-[#31543f]">
                  <TrendingUp className="h-4 w-4" strokeWidth={1.8} /> MEJOR SIGUIENTE MERCADO
                </p>
                <h2 className="mt-4 text-balance font-display text-4xl font-semibold leading-none tracking-[-0.055em] text-[#17231c] sm:text-5xl">
                  {selectedMarket.city}, <span className="text-[#50715c]">{selectedMarket.state}</span>
                </h2>
                <p className="mt-3 text-sm text-[#52645a]">
                  {selectedMarket.evidence === "live"
                    ? "Recomendación calculada con los datos actuales de LeadForge."
                    : "Punto de partida mientras LeadForge reúne historial local."}
                </p>
              </div>
              <div className="min-w-24 border-l border-[#31543f]/20 pl-4 text-right">
                <p className="font-mono text-4xl font-semibold tabular-nums tracking-[-0.06em] text-[#17231c]">
                  {selectedMarket.score}
                </p>
                <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#52645a]">
                  oportunidad
                </p>
              </div>
            </div>

            <div className="mt-7 grid gap-2 sm:grid-cols-2">
              {selectedMarket.reasons.slice(0, 4).map((reason) => (
                <p key={reason} className="flex items-start gap-2 text-sm leading-5 text-[#31543f]">
                  <Check className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} /> {reason}
                </p>
              ))}
            </div>
          </div>
        </article>

        <aside className="rounded-[1.2rem] bg-[#17231c] p-5 text-white sm:p-6">
          <p className="text-xs font-semibold tracking-[0.09em] text-[#b8d49d]">SIGUIENTES OPCIONES</p>
          <div className="mt-5 divide-y divide-white/10">
            {markets.slice(0, 4).map((market) => (
              <button
                key={market.key}
                type="button"
                onClick={() => {
                  setSelectedKey(market.key);
                  setManualLocation(false);
                }}
                className="group flex min-h-14 w-full items-center gap-3 py-3 text-left transition hover:translate-x-1"
              >
                <span className="w-6 font-mono text-xs text-white/35">{String(market.rank).padStart(2, "0")}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{market.city}, {market.state}</span>
                  <span className="mt-0.5 block text-xs text-white/40">Índice {market.score}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-white/25 group-hover:text-[#dce9c9]" />
              </button>
            ))}
          </div>
        </aside>
      </div>

      <form onSubmit={onSubmit} className="mt-6 rounded-[1.1rem] border border-border bg-white/70 p-4 sm:p-5">
        <div className="grid gap-4 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
          <label>
            <span className="mb-2 block text-xs font-semibold text-muted-foreground">¿Qué servicio quieres vender?</span>
            <select name="industry" required className="h-12 w-full rounded-[0.75rem] border border-border bg-white px-3 focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10">
              {INDUSTRIES.map((industry) => (
                <option key={industry.slug} value={industry.slug}>{industry.name}</option>
              ))}
            </select>
          </label>

          {manualLocation ? (
            <div className="grid grid-cols-[1fr_5rem_6.5rem] gap-2">
              <label><span className="mb-2 block text-xs font-semibold text-muted-foreground">Ciudad</span><input name="city" required placeholder="Houston" className="h-12 w-full rounded-[0.75rem] border border-border bg-white px-3 focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10" /></label>
              <label><span className="mb-2 block text-xs font-semibold text-muted-foreground">Estado</span><input name="state" required placeholder="TX" maxLength={2} className="h-12 w-full rounded-[0.75rem] border border-border bg-white px-3 uppercase focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10" /></label>
              <label><span className="mb-2 block text-xs font-semibold text-muted-foreground">ZIP</span><input name="zip" placeholder="77002" inputMode="numeric" className="h-12 w-full rounded-[0.75rem] border border-border bg-white px-3 focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10" /></label>
            </div>
          ) : (
            <label>
              <span className="mb-2 block text-xs font-semibold text-muted-foreground">Mercado recomendado</span>
              <select value={selectedKey} onChange={(event) => setSelectedKey(event.target.value)} className="h-12 w-full rounded-[0.75rem] border border-border bg-white px-3 focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10">
                {markets.map((market) => (
                  <option key={market.key} value={market.key}>#{market.rank} · {market.city}, {market.state} · índice {market.score}</option>
                ))}
              </select>
            </label>
          )}

          <button disabled={loading} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[0.75rem] bg-foreground px-5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-primary active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50">
            <Search className="h-4 w-4" strokeWidth={1.8} />
            {loading ? "Buscando negocios…" : "Buscar negocios"}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
          <button type="button" onClick={() => setManualLocation((value) => !value)} className="inline-flex min-h-9 items-center gap-1 font-semibold text-foreground hover:text-primary">
            <MapPin className="h-3.5 w-3.5" /> {manualLocation ? "Usar recomendación" : "Buscar otra ciudad"}
          </button>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[0.65rem] px-2 text-foreground transition hover:bg-muted/70">
            <input
              type="checkbox"
              checked={autoEnrich}
              onChange={(event) => setAutoEnrich(event.target.checked)}
              className="h-4 w-4 rounded border-border accent-[#31543f]"
            />
            <span>
              Analizar top 5 con Hunter + PageSpeed
              <span className="ml-1 font-normal text-muted-foreground">· caché 7 días</span>
            </span>
          </label>
        </div>
        <p className="mt-2 text-right text-[11px] leading-5 text-muted-foreground">
          Google Maps se consulta en vivo. El análisis usa únicamente el lote permitido y guardado por LeadForge.
        </p>
      </form>

      {(savedSearch || saveError) && (
        <div
          role={saveError ? "alert" : "status"}
          aria-live="polite"
          className={`mt-4 rounded-[1rem] border p-4 sm:p-5 ${
            saveError
              ? "border-red-200 bg-red-50 text-red-950"
              : "border-[#cfdcc2] bg-[#f4f7ef] text-[#17231c]"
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
                  <div className="flex min-h-14 items-center gap-2 rounded-[0.7rem] border border-[#31543f]/10 bg-white/65 px-3">
                    {savedSearch.status === "completed"
                      ? <CheckCircle2 className="h-4 w-4 text-[#31543f]" />
                      : <LoaderCircle className="h-4 w-4 animate-spin text-[#50715c] motion-reduce:animate-none" />}
                    <span><span className="block text-xs font-semibold">1. Guardar lote</span><span className="text-[11px] text-[#52645a]">Nombre + teléfono</span></span>
                  </div>
                  <div className="flex min-h-14 items-center gap-2 rounded-[0.7rem] border border-[#31543f]/10 bg-white/65 px-3">
                    {enrichment?.taskId === savedSearch.taskId && enrichment.status === "processing"
                      ? <LoaderCircle className="h-4 w-4 animate-spin text-[#50715c] motion-reduce:animate-none" />
                      : enrichment?.taskId === savedSearch.taskId && enrichment.status === "completed"
                        ? <CheckCircle2 className="h-4 w-4 text-[#31543f]" />
                        : <Gauge className="h-4 w-4 text-[#738078]" />}
                    <span><span className="block text-xs font-semibold">2. Dolor digital</span><span className="text-[11px] text-[#52645a]">PageSpeed + auditoría</span></span>
                  </div>
                  <div className="flex min-h-14 items-center gap-2 rounded-[0.7rem] border border-[#31543f]/10 bg-white/65 px-3">
                    {enrichment?.taskId === savedSearch.taskId && enrichment.status === "completed"
                      ? <CheckCircle2 className="h-4 w-4 text-[#31543f]" />
                      : <AtSign className="h-4 w-4 text-[#738078]" />}
                    <span><span className="block text-xs font-semibold">3. Contacto directo</span><span className="text-[11px] text-[#52645a]">Hunter, si hay dominio</span></span>
                  </div>
                </div>
              )}

              {savedSearch?.status === "completed" && savedSearch.leadsCount > 0 && !enrichment && !autoEnrich && (
                <button
                  type="button"
                  onClick={() => void enrichSavedTask(savedSearch.taskId)}
                  className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-[0.7rem] bg-[#17231c] px-4 text-xs font-semibold text-white transition hover:bg-[#31543f]"
                >
                  <ShieldCheck className="h-4 w-4" /> Analizar top 5 ahora
                </button>
              )}
              {enrichment && savedSearch && enrichment.taskId === savedSearch.taskId && enrichment.status === "error" && (
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <p className="text-xs text-red-800">{enrichment.message}</p>
                  <button
                    type="button"
                    onClick={() => void enrichSavedTask(savedSearch.taskId, true)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-[0.7rem] border border-red-300 bg-white px-4 text-xs font-semibold text-red-900 transition hover:bg-red-50"
                  >
                    <RefreshCw className="h-4 w-4" /> Reintentar análisis
                  </button>
                </div>
              )}

              {savedSearch && (
                <p className="mt-4 text-xs leading-5 text-[#52645a]">
                  <strong className="text-[#31543f]">Score alto = llama primero:</strong> indica más dolor y una oferta más clara. <Link
                    href={`/leads?task=${encodeURIComponent(savedSearch.taskId)}`}
                    className="font-semibold text-[#31543f] underline underline-offset-4"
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
              <p className="text-xs font-semibold uppercase tracking-[0.09em] text-[#50715c]">LISTOS PARA TRABAJAR</p>
              <h3 id="enriched-leads-title" className="mt-1 font-display text-2xl font-semibold tracking-[-0.035em]">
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
              className="inline-flex min-h-11 items-center gap-2 rounded-[0.7rem] border border-border bg-white px-4 text-xs font-semibold transition hover:border-primary/40 hover:text-primary"
            >
              Ver todos los 70+ <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>

          {enrichment.message && (
            <p className="mt-4 rounded-[0.8rem] border border-dashed border-border bg-muted/35 px-4 py-5 text-sm text-muted-foreground">
              {enrichment.message}
            </p>
          )}

          {enrichment.leads.length > 0 && (
            <div className="mt-4 grid gap-3 xl:grid-cols-2">
              {enrichment.leads.map((lead) => (
                <article key={lead.id} className="rounded-[1rem] border border-border bg-white p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="truncate font-display text-lg font-semibold tracking-[-0.025em]">{lead.name}</h4>
                        {lead.cached && <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">CACHÉ</span>}
                      </div>
                      <p className="mt-1 text-xs font-semibold text-[#50715c]">{lead.recommended_service}</p>
                    </div>
                    <div className={`shrink-0 rounded-[0.65rem] px-3 py-2 text-right ${lead.pain_score >= 70 ? "bg-[#17231c] text-white" : lead.pain_score >= 50 ? "bg-amber-100 text-amber-950" : "bg-muted text-foreground"}`}>
                      <span className="block font-mono text-xl font-semibold leading-none tabular-nums">{lead.pain_score}</span>
                      <span className="mt-1 block text-[9px] font-semibold uppercase tracking-[0.08em] opacity-70">dolor</span>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <div className="rounded-[0.65rem] bg-muted/55 px-3 py-2.5">
                      <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">PageSpeed</span>
                      <span className="mt-1 block font-mono text-sm font-semibold">{lead.page_speed_score ?? "—"}/100</span>
                    </div>
                    <div className="rounded-[0.65rem] bg-muted/55 px-3 py-2.5">
                      <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">SSL</span>
                      <span className="mt-1 block text-sm font-semibold">{lead.has_ssl === true ? "Activo" : lead.has_ssl === false ? "Falta" : "Sin web"}</span>
                    </div>
                    <div className="col-span-2 rounded-[0.65rem] bg-muted/55 px-3 py-2.5 sm:col-span-1">
                      <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">Hunter</span>
                      <span className="mt-1 block truncate text-sm font-semibold">{lead.owner_email ? "Contacto" : "No hallado"}</span>
                    </div>
                  </div>

                  {lead.pain_signals.length > 0 && (
                    <ul className="mt-4 space-y-1.5">
                      {lead.pain_signals.slice(0, 3).map((signal) => (
                        <li key={signal} className="flex items-start gap-2 text-xs leading-5 text-muted-foreground">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#50715c]" /> {signal}
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                    {lead.owner_email && (
                      <a href={`mailto:${lead.owner_email}`} className="inline-flex min-h-11 items-center gap-2 rounded-[0.65rem] bg-[#17231c] px-3 text-xs font-semibold text-white transition hover:bg-[#31543f]">
                        <AtSign className="h-4 w-4" /> {lead.owner_name || lead.owner_email}
                      </a>
                    )}
                    {lead.phone && (
                      <a href={`tel:${lead.phone}`} className="inline-flex min-h-11 items-center gap-2 rounded-[0.65rem] border border-border px-3 text-xs font-semibold transition hover:border-primary/40 hover:text-primary">
                        <Phone className="h-4 w-4" /> Llamar
                      </a>
                    )}
                    <Link href={`/leads/${lead.id}?task=${encodeURIComponent(enrichment.taskId)}`} className="ml-auto inline-flex min-h-11 items-center gap-1 px-2 text-xs font-semibold text-primary hover:text-foreground">
                      Ver diagnóstico <ChevronRight className="h-4 w-4" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}

          {enrichment.failed > 0 && (
            <p className="mt-3 text-xs text-amber-800">
              {enrichment.failed} candidato{enrichment.failed === 1 ? "" : "s"} no pudo completarse; puedes reintentar sin repetir los resultados guardados en caché.
            </p>
          )}
        </section>
      )}

      {error && (
        <div role="alert" className="mt-4 grid gap-3 rounded-[0.9rem] border border-amber-200 bg-amber-50 p-4 text-amber-950 sm:grid-cols-[auto_1fr]">
          <AlertTriangle className="mt-0.5 h-5 w-5" strokeWidth={1.8} />
          <div>
            <p className="text-sm font-semibold">{error.title}</p>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-amber-900/75">{error.message}</p>
          </div>
        </div>
      )}

      {hasSearched && results.length === 0 && (
        <div className="mt-5 rounded-[1rem] border border-dashed border-border px-6 py-10 text-center">
          <p className="font-display text-xl font-semibold">No aparecieron coincidencias.</p>
          <p className="mt-2 text-sm text-muted-foreground">Prueba el siguiente mercado recomendado o una industria más amplia.</p>
        </div>
      )}

      {results.length > 0 && (
        <div className="mt-6">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-display text-2xl font-semibold tracking-[-0.035em]">{results.length} negocios para revisar</p>
              <p className="mt-1 text-sm text-muted-foreground">Primero aparecen los que combinan dolor digital y contacto disponible.</p>
            </div>
            <span translate="no" className="text-xs text-muted-foreground">Google Maps</span>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {results.map((place) => (
              <article key={place.source_id} className="rounded-[0.95rem] border border-border bg-white/70 p-4 transition hover:-translate-y-0.5 hover:border-primary/35">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">{place.business_name}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{place.category}</p>
                  </div>
                  {!place.website && <span className="rounded-[0.35rem] bg-[#e9f0df] px-2 py-1 text-[11px] font-semibold text-[#31543f]">Sin sitio</span>}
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
