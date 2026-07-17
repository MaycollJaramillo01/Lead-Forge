import { describe, expect, it } from "vitest";
import { rankMarketRecommendations } from "@/lib/markets/recommendations";

describe("rankMarketRecommendations", () => {
  it("puts a reachable high-pain market first", () => {
    const ranked = rankMarketRecommendations([
      {
        city: "Houston",
        state: "TX",
        totalLeads: 20,
        noWebsite: 15,
        withPhone: 18,
        qualifiedLeads: 14,
        recentLeads: 12,
      },
      {
        city: "Los Angeles",
        state: "CA",
        totalLeads: 20,
        noWebsite: 2,
        withPhone: 3,
        qualifiedLeads: 1,
        recentLeads: 1,
      },
    ]);

    expect(ranked[0]).toMatchObject({ city: "Houston", state: "TX", rank: 1, evidence: "live" });
    expect(ranked[0].reasons).toContain("14 listos para contactar: teléfono y sin sitio");
  });

  it("returns every priority market with a stable fallback when no data exists", () => {
    const ranked = rankMarketRecommendations([]);
    expect(ranked).toHaveLength(12);
    expect(ranked[0]).toMatchObject({ city: "Los Angeles", evidence: "baseline", rank: 1 });
    expect(ranked.every((market) => market.reasons.length > 0)).toBe(true);
  });

  it("uses historical yield as supporting evidence", () => {
    const ranked = rankMarketRecommendations(
      [{ city: "Miami", state: "FL", totalLeads: 5, noWebsite: 3, withPhone: 4, qualifiedLeads: 3, recentLeads: 2 }],
      [{ city: "Miami", state: "FL", completedSearches: 3, averageLeads: 18.4 }],
    );
    const miami = ranked.find((market) => market.city === "Miami");
    expect(miami?.reasons).toContain("18.4 leads por búsqueda reciente");
  });

  it("does not let a tiny perfect sample beat a market with real sales volume", () => {
    const ranked = rankMarketRecommendations([
      {
        city: "Houston",
        state: "TX",
        totalLeads: 2,
        noWebsite: 1,
        withPhone: 2,
        qualifiedLeads: 1,
        recentLeads: 2,
      },
      {
        city: "San Antonio",
        state: "TX",
        totalLeads: 220,
        noWebsite: 42,
        withPhone: 180,
        qualifiedLeads: 36,
        recentLeads: 80,
      },
    ]);

    expect(ranked[0]).toMatchObject({ city: "San Antonio", state: "TX" });
  });
});
