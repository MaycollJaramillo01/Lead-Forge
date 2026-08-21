"use client";

import { useState } from "react";
import { Globe2, Layers3, MapPinned, Radar, Search } from "lucide-react";
import type { MarketRecommendation } from "@/lib/markets/recommendations";
import { CampaignForm } from "./campaign-form";
import { GooglePlacesSearch } from "./google-places-search";
import { DailyNicheSearch } from "./latino-construction-search";
import { NicheForm } from "./niche-form";
import { UnitedKingdomSearch } from "./united-kingdom-search";

const TABS = [
  { id: "google", label: "Oportunidad recomendada", description: "Usa el historial para sugerir dónde buscar.", icon: MapPinned },
  { id: "construction", label: "Nicho del día", description: "Ejecuta la rotación diaria del mercado.", icon: Radar },
  { id: "general", label: "Búsqueda personalizada", description: "Define industria y ubicación manualmente.", icon: Search },
  { id: "batch", label: "Varios nichos", description: "Lanza varias búsquedas en un solo paso.", icon: Layers3 },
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
  const activeTab = TABS.find((tab) => tab.id === active) ?? TABS[0];

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border bg-surface-sunken/50 px-4 py-4 sm:px-6">
        <div>
          <p className="eyebrow-muted">Paso 1</p>
          <div className="mt-1 flex items-center gap-2 text-sm font-semibold"><Globe2 className="h-4 w-4 text-primary" strokeWidth={1.8} /><span>Elige el país</span></div>
        </div>
        <div className="inline-flex rounded-lg border border-border bg-surface p-1" role="radiogroup" aria-label="País de búsqueda">
          {(Object.keys(COUNTRY_UI) as SearchCountry[]).map((id) => (
            <button key={id} type="button" role="radio" aria-checked={country === id} onClick={() => setCountry(id)} className={`min-h-8 rounded-md px-3.5 text-sm font-medium transition-colors duration-fast ${country === id ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>{COUNTRY_UI[id].label}</button>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-[19rem_minmax(0,1fr)]">
        <aside className="border-b border-border bg-surface-sunken/35 p-4 sm:p-5 lg:border-b-0 lg:border-r">
          <div className="mb-3 px-1">
            <p className="eyebrow-muted">Paso 2</p>
            <h2 className="mt-1 text-sm font-semibold">Elige cómo buscar</h2>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1" role="tablist" aria-label="Tipos de búsqueda">
            {TABS.map((tab) => {
              const selected = active === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`search-tab-${tab.id}`}
                  aria-controls={`search-panel-${tab.id}`}
                  aria-selected={selected}
                  onClick={() => setActive(tab.id)}
                  className={`flex min-h-[4.5rem] items-start gap-3 rounded-xl border p-3 text-left transition-all duration-fast ${
                    selected
                      ? "border-primary/25 bg-primary-soft text-foreground"
                      : "border-transparent text-muted-foreground hover:border-border hover:bg-surface"
                  }`}
                >
                  <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg ${selected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                    <tab.icon className="h-4 w-4" strokeWidth={1.8} />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">{tab.label}</span>
                    <span className="mt-1 block text-xs leading-4 text-muted-foreground">{tab.description}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        <div className="min-w-0">
          <div className="border-b border-border px-5 py-4 sm:px-6 lg:px-8">
            <p className="eyebrow-muted">Paso 3</p>
            <h2 className="mt-1 font-display text-lg tracking-[-0.02em]">{activeTab.label}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{activeTab.description}</p>
          </div>
          <div id={`search-panel-${active}`} role="tabpanel" aria-labelledby={`search-tab-${active}`} className="p-5 sm:p-6 lg:p-8">
            {/* Nicho del día y el explorador de Google Places solo tienen mercados
                y sesgo regional definidos para US/GB; España entra por las
                búsquedas persistentes de OpenStreetMap. */}
            {active === "construction" && (country === "ES"
              ? <div className="alert-warning"><p>El nicho del día está definido para USA y Reino Unido. Para España usa <strong>Búsqueda personalizada</strong> o <strong>Varios nichos</strong>.</p></div>
              : <DailyNicheSearch key={country} country={country} />)}
            {active === "google" && (country === "US"
              ? <GooglePlacesSearch markets={marketRecommendations} />
              : country === "GB"
                ? <UnitedKingdomSearch />
                : <div className="alert-warning"><p>La oportunidad recomendada está habilitada para USA y Reino Unido. Para España usa <strong>Búsqueda personalizada</strong>, que además guarda los leads.</p></div>)}
            {active === "general" && <CampaignForm key={country} country={country} />}
            {active === "batch" && <NicheForm key={country} country={country} />}
          </div>
        </div>
      </div>
    </section>
  );
}
