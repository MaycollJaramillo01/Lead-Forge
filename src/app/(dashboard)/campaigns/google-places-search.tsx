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
    <section>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.1em] text-primary">EXPLORACIÓN EN VIVO</p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.04em]">Amplía la cobertura con Google Places.</h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
            Consulta términos en español e inglés. Los resultados son temporales y no confirman la identidad del propietario.
          </p>
        </div>
        <span className="border-l border-border pl-4 text-xs leading-5 text-muted-foreground">
          Sesión efímera<br /><strong className="font-semibold text-foreground">sin guardado ni exportación</strong>
        </span>
      </div>

      <form onSubmit={onSubmit} className="mt-7 grid gap-3 text-sm md:grid-cols-[1.35fr_1fr_6rem_7rem_auto] md:items-end">
        <label><span className="mb-2 block text-xs font-semibold text-muted-foreground">Industria</span><select name="industry" required className="h-12 w-full rounded-[0.75rem] border border-border bg-white px-3 focus:border-primary focus:outline-none">
          {INDUSTRIES.map((industry) => (
            <option key={industry.slug} value={industry.slug}>{industry.name}</option>
          ))}
        </select></label>
        <label><span className="mb-2 block text-xs font-semibold text-muted-foreground">Ciudad</span><input name="city" placeholder="Houston" className="h-12 w-full rounded-[0.75rem] border border-border bg-white px-3 focus:border-primary focus:outline-none" /></label>
        <label><span className="mb-2 block text-xs font-semibold text-muted-foreground">Estado</span><input name="state" placeholder="TX" maxLength={2} className="h-12 w-full rounded-[0.75rem] border border-border bg-white px-3 uppercase focus:border-primary focus:outline-none" /></label>
        <label><span className="mb-2 block text-xs font-semibold text-muted-foreground">ZIP</span><input name="zip" placeholder="77002" inputMode="numeric" className="h-12 w-full rounded-[0.75rem] border border-border bg-white px-3 focus:border-primary focus:outline-none" /></label>
        <button disabled={loading} className="min-h-12 rounded-[0.75rem] bg-foreground px-5 font-semibold text-white hover:-translate-y-0.5 hover:bg-primary disabled:opacity-50">
          {loading ? "Buscando…" : "Buscar en vivo"}
        </button>
      </form>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {results.length > 0 && (
        <div className="mt-7 rounded-[1rem] border border-border bg-muted/25 p-4">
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
