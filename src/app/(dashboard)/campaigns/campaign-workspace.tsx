"use client";

import { useState } from "react";
import type { MarketRecommendation } from "@/lib/markets/recommendations";
import { CampaignForm } from "./campaign-form";
import { GooglePlacesSearch } from "./google-places-search";
import { LatinoConstructionSearch } from "./latino-construction-search";
import { NicheForm } from "./niche-form";
import { UnitedKingdomSearch } from "./united-kingdom-search";

const TABS = [
  { id: "construction", label: "Construcción latina" },
  { id: "google", label: "Mejor oportunidad" },
  { id: "uk", label: "Reino Unido" },
  { id: "general", label: "Búsqueda general" },
  { id: "batch", label: "Lotes rápidos" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function CampaignWorkspace({
  marketRecommendations,
}: {
  marketRecommendations: MarketRecommendation[];
}) {
  const [active, setActive] = useState<TabId>("google");

  return (
    <section className="overflow-hidden rounded-[1.6rem] border border-border bg-white/75 shadow-[0_30px_80px_-60px_rgba(34,49,40,0.5)] backdrop-blur-sm">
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
        {active === "construction" && <LatinoConstructionSearch />}
        {active === "google" && <GooglePlacesSearch markets={marketRecommendations} />}
        {active === "uk" && <UnitedKingdomSearch />}
        {active === "general" && <CampaignForm />}
        {active === "batch" && <NicheForm />}
      </div>
    </section>
  );
}
