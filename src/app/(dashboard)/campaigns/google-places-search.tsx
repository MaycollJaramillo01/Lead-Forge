"use client";

import { useState } from "react";
import { INDUSTRIES } from "@/lib/industry/map";

interface PlaceResult {
  source_id: string;
  business_name: string;
  category: string;
  address: string;
  phone: string;
  website: string;
  raw_tags: { googleMapsUri?: string };
}

export function GooglePlacesSearch() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<PlaceResult[]>([]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setResults([]);
    const form = new FormData(event.currentTarget);
    const body = Object.fromEntries(
      ["industry", "city", "state", "zip"]
        .map((key) => [key, String(form.get(key) ?? "").trim()])
        .filter(([, value]) => value),
    );

    try {
      const response = await fetch("/api/google-places/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "No se pudo consultar Google Places");
      setResults(data.results ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="space-y-4 rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium">Explorador latino en Google Places</p>
          <p className="mt-0.5 max-w-2xl text-xs text-muted-foreground">
            Búsqueda en vivo con términos en español e inglés. Prioriza negocios activos,
            con teléfono y sin sitio web; no confirma la identidad del propietario.
          </p>
        </div>
        <span className="rounded-full border border-border px-2 py-1 text-xs text-muted-foreground">
          No guarda ni exporta resultados
        </span>
      </div>

      <form onSubmit={onSubmit} className="grid gap-2 text-sm md:grid-cols-[1.4fr_1fr_90px_120px_auto]">
        <select name="industry" required className="rounded border border-border px-2 py-1.5">
          {INDUSTRIES.map((industry) => (
            <option key={industry.slug} value={industry.slug}>{industry.name}</option>
          ))}
        </select>
        <input name="city" placeholder="Ciudad (Houston)" className="rounded border border-border px-2 py-1.5" />
        <input name="state" placeholder="TX" maxLength={2} className="rounded border border-border px-2 py-1.5 uppercase" />
        <input name="zip" placeholder="ZIP" inputMode="numeric" className="rounded border border-border px-2 py-1.5" />
        <button disabled={loading} className="rounded bg-primary px-4 py-1.5 text-white disabled:opacity-50">
          {loading ? "Buscando…" : "Buscar en vivo"}
        </button>
      </form>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {results.length > 0 && (
        <div className="rounded-lg border border-border bg-muted/20 p-3">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">{results.length} coincidencias temporales</p>
            <span translate="no" className="whitespace-nowrap text-xs font-normal text-[#5e5e5e]">
              Google Maps
            </span>
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            {results.map((place) => (
              <article key={place.source_id} className="rounded-md border border-border bg-background p-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">{place.business_name}</p>
                    <p className="text-xs text-muted-foreground">{place.category}</p>
                  </div>
                  {!place.website && (
                    <span className="whitespace-nowrap rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-900">
                      Sin sitio
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{place.address}</p>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                  {place.phone && <a href={`tel:${place.phone}`} className="underline underline-offset-2">{place.phone}</a>}
                  {place.website && <a href={place.website} target="_blank" rel="noreferrer" className="underline underline-offset-2">Sitio web</a>}
                  {place.raw_tags.googleMapsUri && (
                    <a href={place.raw_tags.googleMapsUri} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                      Ver en Google Maps
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
