import {
  LATINO_CONSTRUCTION_MARKETS,
  type PriorityMarket,
} from "./latinoConstruction";

export interface MarketLeadSignal {
  city: string;
  state: string;
  totalLeads: number;
  noWebsite: number;
  withPhone: number;
  qualifiedLeads: number;
  recentLeads: number;
}

export interface MarketTaskSignal {
  city: string;
  state: string;
  completedSearches: number;
  averageLeads: number;
}

export interface MarketRecommendation extends PriorityMarket {
  key: string;
  rank: number;
  score: number;
  evidence: "live" | "baseline";
  reasons: string[];
  stats: {
    totalLeads: number;
    noWebsite: number;
    withPhone: number;
    qualifiedLeads: number;
    recentLeads: number;
    completedSearches: number;
    averageLeads: number;
  };
}

const marketKey = (city: string, state: string): string =>
  `${city.trim().toLowerCase()}|${state.trim().toUpperCase()}`;

function boundedRatio(value: number, total: number): number {
  return total > 0 ? Math.min(1, Math.max(0, value / total)) : 0;
}

/**
 * Ranks markets by sales opportunity: digital pain, reachable phone numbers,
 * recent supply, and historical search yield. The demographic list is only a
 * fallback prior when LeadForge has not collected evidence for a market yet.
 */
export function rankMarketRecommendations(
  leadSignals: MarketLeadSignal[],
  taskSignals: MarketTaskSignal[] = [],
): MarketRecommendation[] {
  const leadsByMarket = new Map(
    leadSignals.map((signal) => [marketKey(signal.city, signal.state), signal]),
  );
  const tasksByMarket = new Map(
    taskSignals.map((signal) => [marketKey(signal.city, signal.state), signal]),
  );

  const scored = LATINO_CONSTRUCTION_MARKETS.map((market, index) => {
    const key = marketKey(market.city, market.state);
    const leads = leadsByMarket.get(key);
    const tasks = tasksByMarket.get(key);
    const totalLeads = leads?.totalLeads ?? 0;
    const noWebsite = leads?.noWebsite ?? 0;
    const withPhone = leads?.withPhone ?? 0;
    const qualifiedLeads = leads?.qualifiedLeads ?? 0;
    const recentLeads = leads?.recentLeads ?? 0;
    const completedSearches = tasks?.completedSearches ?? 0;
    const averageLeads = tasks?.averageLeads ?? 0;
    const hasLiveEvidence = totalLeads > 0 || completedSearches > 0;

    // Absolute opportunity matters more than percentages. This prevents a
    // two-lead sample from outranking a city with dozens of sales-ready leads.
    const sampleConfidence = Math.min(1, totalLeads / 50);
    const marketPrior = Math.max(4, 10 - index * 0.5);
    const baseline = Math.max(15, 26 - index);
    const score = hasLiveEvidence
      ? Math.round(
          marketPrior +
          Math.min(1, qualifiedLeads / 40) * 35 +
          Math.min(1, noWebsite / 80) * 10 +
          Math.min(1, withPhone / 150) * 10 +
          boundedRatio(noWebsite, totalLeads) * 10 * sampleConfidence +
          boundedRatio(withPhone, totalLeads) * 8 * sampleConfidence +
          Math.min(1, recentLeads / 100) * 8 +
          Math.min(1, averageLeads / 75) * 6 +
          Math.min(1, completedSearches / 5) * 3,
        )
      : Math.round(baseline);

    const reasons = hasLiveEvidence
      ? [
          qualifiedLeads > 0
            ? `${qualifiedLeads} listos para contactar: teléfono y sin sitio`
            : null,
          noWebsite > 0 ? `${noWebsite} negocios sin sitio web` : null,
          withPhone > 0 ? `${withPhone} con teléfono disponible` : null,
          completedSearches > 0
            ? `${averageLeads.toFixed(1)} leads por búsqueda reciente`
            : null,
          recentLeads > 0 ? `${recentLeads} captados en 30 días` : null,
        ].filter((reason): reason is string => Boolean(reason))
      : [
          "Mercado prioritario por tamaño urbano y presencia latina",
          "Aún sin suficiente historial en LeadForge",
        ];

    return {
      ...market,
      key,
      rank: 0,
      score,
      evidence: hasLiveEvidence ? "live" as const : "baseline" as const,
      reasons,
      stats: {
        totalLeads,
        noWebsite,
        withPhone,
        qualifiedLeads,
        recentLeads,
        completedSearches,
        averageLeads,
      },
    };
  });

  return scored
    .sort((a, b) => b.score - a.score || a.city.localeCompare(b.city))
    .map((market, index) => ({ ...market, rank: index + 1 }));
}
