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
export type SearchCountry = "US" | "GB";

export function CampaignWorkspace({
  marketRecommendations,
}: {
  marketRecommendations: MarketRecommendation[];
}) {
  const [active, setActive] = useState<TabId>("google");
  const [country, setCountry] = useState<SearchCountry>("US");

  return (
    <section className="overflow-hidden rounded-[1.6rem] border border-border bg-white/75 shadow-[0_30px_80px_-60px_rgba(34,49,40,0.5)] backdrop-blur-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/35 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2 text-sm font-semibold"><Globe2 className="h-4 w-4 text-primary" /><span>País de búsqueda</span></div>
        <div className="inline-flex rounded-[0.85rem] border border-border bg-white p-1" role="radiogroup" aria-label="País de búsqueda">
          {([{ id: "US", label: "USA" }, { id: "GB", label: "Reino Unido" }] as const).map((option) => (
            <button key={option.id} type="button" role="radio" aria-checked={country === option.id} onClick={() => setCountry(option.id)} className={`min-h-11 rounded-[0.65rem] px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${country === option.id ? "bg-foreground text-white shadow-sm" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>{option.label}</button>
          ))}
        </div>
      </div>
      <div className="no-scrollbar overflow-x-auto border-b border-border px-3 pt-3 sm:px-5">
        <div className="flex min-w-max gap-1" role="tablist" aria-label="Tipos de búsqueda">
          {TABS.map((tab) => (
            <button key={tab.id} type="button" role="tab" aria-selected={active === tab.id} onClick={() => setActive(tab.id)} className={`min-h-11 rounded-t-[0.8rem] border-b-2 px-4 text-sm font-semibold ${active === tab.id ? "border-primary bg-muted/[0.65] text-foreground" : "border-transparent text-muted-foreground hover:bg-muted/40 hover:text-foreground"}`}>
              {tab.label}
            </button>
          ))}
        </div>
      </div>
      <div className="p-5 sm:p-7 lg:p-9">
        {active === "construction" && <DailyNicheSearch key={country} country={country} />}
        {active === "google" && (country === "US" ? <GooglePlacesSearch markets={marketRecommendations} /> : <UnitedKingdomSearch />)}
        {active === "general" && <CampaignForm key={country} country={country} />}
        {active === "batch" && <NicheForm key={country} country={country} />}
      </div>
    </section>
  );
}
