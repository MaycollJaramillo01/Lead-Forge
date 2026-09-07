import { describe, expect, it } from "vitest";
import { queuedLeadFromRow } from "@/lib/outreach/call-queue";

describe("queuedLeadFromRow", () => {
  it("sends the business identity and sales context to the dialer", () => {
    const lead = queuedLeadFromRow({
      id: 448430n,
      name: "Quality Drywall & Service",
      phone_e164: "+12819226411",
      website: null,
      category: "Drywall contractor",
      city: "Houston",
      region: "TX",
      country: "US",
      opportunity_score: 77,
      opportunity_band: "hot",
      website_fit_score: 82,
      ads_fit_score: 40,
      contactability_score: 65,
      pain_score: 55,
      score_breakdown: { recommended_service: "website" },
      pain_signals: [],
      source: "google_places",
      keyword: "drywall contractor",
      location: "Houston, TX",
      source_metadata: {
        rawTags: {
          matchedQuery: "drywall contractor hispanic owned in Houston, TX",
          googleMapsUri: "https://maps.google.com/example",
        },
      },
      created_at: new Date("2026-09-06T21:53:45.053Z"),
    });

    expect(lead).toMatchObject({
      companyName: "Quality Drywall & Service",
      firstName: "Quality Drywall & Service",
      phone: "+12819226411",
      country: "US",
      region: "TX",
      segment: "LATINO",
      score: 77,
      notes: "Sitio web profesional · Drywall contractor · Houston · TX · US",
      brief: {
        category: "Drywall contractor",
        city: "Houston",
        recommendedService: "Sitio web profesional",
        painSignals: ["No tiene sitio web"],
        provider: "google_places",
        searchKeyword: "drywall contractor",
      },
    });
  });

  it("does not infer a language segment from the business name", () => {
    const lead = queuedLeadFromRow({
      id: 1,
      name: "Contreras Drywall",
      phone_e164: "+17135550123",
      source_metadata: { rawTags: { matchedQuery: "drywall contractor in Houston" } },
      score_breakdown: { recommended_service: "ads" },
    });

    expect(lead.segment).toBe("GENERAL");
    expect(lead.brief.recommendedService).toBe("Campañas de Google Ads");
  });
});
