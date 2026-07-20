"use client";

import { AlertTriangle, ExternalLink, MapPin, Search } from "lucide-react";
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

const UK_MARKETS = [
  { city: "London", region: "Greater London" },
  { city: "Manchester", region: "Greater Manchester" },
  { city: "Birmingham", region: "West Midlands" },
  { city: "Leeds", region: "West Yorkshire" },
  { city: "Glasgow", region: "Scotland" },
] as const;

export function UnitedKingdomSearch() {
  const [market, setMarket] = useState("London|Greater London");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [searched, setSearched] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setResults([]);
    setSearched(false);
    const form = new FormData(event.currentTarget);
    const [city, region] = market.split("|");
    try {
      const response = await fetch("/api/google-places/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          country: "GB",
          industry: String(form.get("industry") ?? ""),
          city,
          state: region,
          zip: String(form.get("postcode") ?? "").trim() || undefined,
        }),
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({})) as { results?: PlaceResult[]; error?: string };
      if (!response.ok) throw new Error(data.error ?? "No se pudo completar la búsqueda en Reino Unido.");
      setResults(data.results ?? []);
      setSearched(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section>
      <div className="rounded-[1.2rem] bg-[#17231c] p-6 text-white sm:p-8">
        <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.09em] text-[#b8d49d]"><MapPin className="h-4 w-4" /> REINO UNIDO</p>
        <h2 className="mt-4 font-display text-4xl font-semibold tracking-[-0.05em] sm:text-5xl">Encuentra negocios locales en UK</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-white/60">Consulta Google Maps en inglés y limita los resultados geográficamente a Reino Unido.</p>
      </div>

      <form onSubmit={onSubmit} className="mt-6 rounded-[1.1rem] border border-border bg-white/70 p-4 sm:p-5">
        <div className="grid gap-4 lg:grid-cols-[1fr_1fr_0.7fr_auto] lg:items-end">
          <label><span className="mb-2 block text-xs font-semibold text-muted-foreground">Servicio</span><select name="industry" required className="h-12 w-full rounded-[0.75rem] border border-border bg-white px-3 focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10">{INDUSTRIES.map((industry) => <option key={industry.slug} value={industry.slug}>{industry.name}</option>)}</select></label>
          <label><span className="mb-2 block text-xs font-semibold text-muted-foreground">Ciudad</span><select value={market} onChange={(event) => setMarket(event.target.value)} className="h-12 w-full rounded-[0.75rem] border border-border bg-white px-3 focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10">{UK_MARKETS.map((item) => <option key={item.city} value={`${item.city}|${item.region}`}>{item.city}, {item.region}</option>)}</select></label>
          <label><span className="mb-2 block text-xs font-semibold text-muted-foreground">Código postal (opcional)</span><input name="postcode" placeholder="SW1A 1AA" maxLength={10} className="h-12 w-full rounded-[0.75rem] border border-border bg-white px-3 uppercase focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10" /></label>
          <button disabled={loading} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[0.75rem] bg-foreground px-5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-primary active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50"><Search className="h-4 w-4" />{loading ? "Buscando…" : "Buscar en UK"}</button>
        </div>
        <p className="mt-4 border-t border-border pt-4 text-xs text-muted-foreground">Los resultados de Google Maps se muestran en vivo y no se guardan ni exportan.</p>
      </form>

      {error && <div role="alert" className="mt-4 flex gap-3 rounded-[0.9rem] border border-amber-200 bg-amber-50 p-4 text-amber-950"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" /><div><p className="text-sm font-semibold">No pudimos completar la búsqueda</p><p className="mt-1 text-sm text-amber-900/75">{error}</p></div></div>}
      {searched && results.length === 0 && <div className="mt-5 rounded-[1rem] border border-dashed border-border px-6 py-10 text-center"><p className="font-display text-xl font-semibold">No aparecieron coincidencias.</p><p className="mt-2 text-sm text-muted-foreground">Prueba otra ciudad o un servicio más amplio.</p></div>}
      {results.length > 0 && <div className="mt-6"><div className="mb-4"><p className="font-display text-2xl font-semibold tracking-[-0.035em]">{results.length} negocios para revisar</p><p className="mt-1 text-sm text-muted-foreground">Resultados de Reino Unido, ordenados por oportunidad de contacto.</p></div><div className="grid gap-3 md:grid-cols-2">{results.map((place) => <article key={place.source_id} className="rounded-[0.95rem] border border-border bg-white/70 p-4 transition hover:-translate-y-0.5 hover:border-primary/35"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{place.business_name}</p><p className="mt-1 text-xs text-muted-foreground">{place.category}</p></div>{!place.website && <span className="rounded-[0.35rem] bg-[#e9f0df] px-2 py-1 text-[11px] font-semibold text-[#31543f]">Sin sitio</span>}</div><p className="mt-3 text-xs leading-5 text-muted-foreground">{place.address}</p><div className="mt-4 flex flex-wrap gap-3 text-xs font-semibold">{place.phone && <a href={`tel:${place.phone}`} className="text-primary hover:underline">{place.phone}</a>}{place.website && <a href={place.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-primary">Sitio web <ExternalLink className="h-3 w-3" /></a>}{place.raw_tags.googleMapsUri && <a href={place.raw_tags.googleMapsUri} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-primary">Google Maps <ExternalLink className="h-3 w-3" /></a>}</div></article>)}</div></div>}
    </section>
  );
}
