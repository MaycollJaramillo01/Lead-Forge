"use client";

import { useState } from "react";
import { Globe2 } from "lucide-react";
import type { MarketRecommendation } from "@/lib/markets/recommendations";
import { CampaignForm } from "./campaign-form";
import { GooglePlacesSearch } from "./google-places-search";
import { DailyNicheSearch } from "./latino-construction-search";
import { NicheForm } from "./niche-form";
import { UnitedKingdomSearch } from "./united-kingdom-search";

const TABS = [
  { id: "construction", label: "Nicho del día" },
  { id: "google", label: "Mejor oportunidad" },
  { id: "general", label: "Búsqueda general" },
  { id: "batch", label: "Lotes rápidos" },
] as const;

type TabId = (typeof TABS)[number]["id"];
export type SearchCountry = "US" | "GB" | "ES";

/**
 * Etiquetas y ejemplos por país. Vive acá para que agregar un país sea una
 * entrada en este mapa y no un ternario más en cada formulario.
 */
export const COUNTRY_UI: Record<SearchCountry, {
  label: string;
  regionLabel: string;
  regionMax: number;
  zipLabel: string;
  cityPlaceholder: string;
  regionPlaceholder: string;
  zipPlaceholder: string;
}> = {
  US: { label: "USA", regionLabel: "Estado", regionMax: 2, zipLabel: "ZIP", cityPlaceholder: "Dallas", regionPlaceholder: "TX", zipPlaceholder: "75201" },
  GB: { label: "Reino Unido", regionLabel: "Región", regionMax: 100, zipLabel: "Código postal", cityPlaceholder: "London", regionPlaceholder: "Greater London", zipPlaceholder: "SW1A 1AA" },
  ES: { label: "España", regionLabel: "Provincia", regionMax: 100, zipLabel: "Código postal", cityPlaceholder: "Málaga", regionPlaceholder: "Málaga", zipPlaceholder: "29001" },
};

export function CampaignWorkspace({
  marketRecommendations,
}: {
  marketRecommendations: MarketRecommendation[];
}) {
  const [active, setActive] = useState<TabId>("google");
  const [country, setCountry] = useState<SearchCountry>("US");

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-sunken/50 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2 text-sm font-medium"><Globe2 className="h-4 w-4 text-primary" strokeWidth={1.8} /><span>País de búsqueda</span></div>
        <div className="inline-flex rounded-lg border border-border bg-surface p-1" role="radiogroup" aria-label="País de búsqueda">
          {(Object.keys(COUNTRY_UI) as SearchCountry[]).map((id) => (
            <button key={id} type="button" role="radio" aria-checked={country === id} onClick={() => setCountry(id)} className={`min-h-8 rounded-md px-3.5 text-sm font-medium transition-colors duration-fast ${country === id ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>{COUNTRY_UI[id].label}</button>
          ))}
        </div>
      </div>
      <div className="no-scrollbar overflow-x-auto border-b border-border px-3 sm:px-5">
        <div className="flex min-w-max gap-1" role="tablist" aria-label="Tipos de búsqueda">
          {TABS.map((tab) => (
            <button key={tab.id} type="button" role="tab" aria-selected={active === tab.id} onClick={() => setActive(tab.id)} className={`min-h-11 border-b-2 px-3.5 text-sm font-medium transition-colors duration-fast ${active === tab.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
              {tab.label}
            </button>
          ))}
        </div>
      </div>
      <div className="p-5 sm:p-6 lg:p-8">
        {/* Nicho del día y el explorador de Google Places solo tienen mercados
            y sesgo regional definidos para US/GB; España entra por las
            búsquedas persistentes de OpenStreetMap. */}
        {active === "construction" && (country === "ES"
          ? <p className="text-sm text-muted-foreground">El nicho del día está definido para USA y Reino Unido. Para España usa <strong>Búsqueda general</strong> o <strong>Lotes rápidos</strong>.</p>
          : <DailyNicheSearch key={country} country={country} />)}
        {active === "google" && (country === "US"
          ? <GooglePlacesSearch markets={marketRecommendations} />
          : country === "GB"
            ? <UnitedKingdomSearch />
            : <p className="text-sm text-muted-foreground">El explorador visual de Google Places está habilitado para USA y Reino Unido. Para España usa <strong>Búsqueda general</strong>, que además guarda los leads.</p>)}
        {active === "general" && <CampaignForm key={country} country={country} />}
        {active === "batch" && <NicheForm key={country} country={country} />}
      </div>
    </section>
  );
}
