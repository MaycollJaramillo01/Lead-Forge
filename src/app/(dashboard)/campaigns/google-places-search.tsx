"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  ChevronRight,
  Database,
  MapPin,
  Search,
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

interface ApiPayload {
  taskId?: unknown;
  error?: unknown;
  code?: string;
  results?: PlaceResult[];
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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<SearchError | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedSearch, setSavedSearch] = useState<SavedSearch | null>(null);
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [manualLocation, setManualLocation] = useState(false);
  const [selectedKey, setSelectedKey] = useState(markets[0]?.key ?? "");

  const selectedMarket = useMemo(
    () => markets.find((market) => market.key === selectedKey) ?? markets[0],
    [markets, selectedKey],
  );

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setSaveError(null);
    setSavedSearch(null);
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
          <span>Google Maps se muestra en vivo; el lote permanente se guarda por separado</span>
        </div>
      </form>

      {(savedSearch || saveError) && (
        <div
          role={saveError ? "alert" : "status"}
          className={`mt-4 grid gap-3 rounded-[0.9rem] border p-4 sm:grid-cols-[auto_1fr] ${
            saveError
              ? "border-red-200 bg-red-50 text-red-950"
              : "border-emerald-200 bg-emerald-50 text-emerald-950"
          }`}
        >
          <Database className="mt-0.5 h-5 w-5" strokeWidth={1.8} />
          <div>
            <p className="text-sm font-semibold">
              {saveError
                ? "No se pudo completar el lote permanente"
                : savedSearch?.status === "completed"
                  ? savedSearch.leadsCount > 0
                    ? `${savedSearch.leadsCount} leads guardados con nombre y teléfono`
                    : "La búsqueda terminó sin teléfonos públicos verificables"
                  : savedSearch?.status === "running"
                    ? "Verificando teléfonos y priorizando oportunidades…"
                    : "Búsqueda permanente en cola…"}
            </p>
            {saveError && <p className="mt-1 text-sm opacity-75">{saveError}</p>}
            {savedSearch && (
              <p className="mt-1 text-sm leading-6 opacity-75">
                Nombre y teléfono quedan congelados en esta búsqueda. <Link
                  href={`/leads?task=${encodeURIComponent(savedSearch.taskId)}`}
                  className="font-semibold underline underline-offset-4"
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
