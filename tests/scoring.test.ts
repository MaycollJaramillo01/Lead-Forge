import { describe, expect, it } from "vitest";
import {
  computeOpportunityScore,
  type OpportunityScoreInput,
} from "@/lib/scoring";

const base: OpportunityScoreInput = {
  industry: "roofing",
  isActive: true,
  hasPhone: true,
  hasEmail: false,
  hasAddress: true,
  hasWebsite: true,
  websiteReachable: true,
  perfScore: 0.9,
  isMobileFriendly: true,
  hasHttps: true,
  cheapBuilder: false,
  hasContactForm: true,
  inCrux: true,
  highCompetition: false,
};

describe("computeOpportunityScore", () => {
  it("prioritizes an active, contactable high-value business without a website", () => {
    const result = computeOpportunityScore({
      ...base,
      hasWebsite: false,
      websiteReachable: null,
      perfScore: null,
      isMobileFriendly: null,
      hasHttps: null,
      hasContactForm: null,
      inCrux: null,
    });
    expect(result.websiteFitScore).toBeGreaterThanOrEqual(90);
    expect(result.opportunityScore).toBeGreaterThanOrEqual(70);
    expect(result.priority).toBe("hot");
    expect(result.recommendedService).toBe("website");
  });

  it("caps uncontactable research records below sales-ready", () => {
    const result = computeOpportunityScore({
      ...base,
      hasPhone: false,
      hasAddress: false,
      hasWebsite: false,
      websiteReachable: null,
      perfScore: null,
      isMobileFriendly: null,
      hasHttps: null,
      hasContactForm: null,
      inCrux: null,
    });
    expect(result.contactabilityScore).toBe(0);
    expect(result.opportunityScore).toBeLessThan(50);
    expect(result.priority).toBe("cold");
  });

  it("recommends ads for a healthy, contactable service business", () => {
    const result = computeOpportunityScore(base);
    expect(result.adsFitScore).toBeGreaterThan(result.websiteFitScore);
    expect(result.recommendedService).toBe("ads");
  });

  it("stacks observable website problems", () => {
    const result = computeOpportunityScore({
      ...base,
      websiteReachable: false,
      perfScore: 0.2,
      isMobileFriendly: false,
      hasHttps: false,
      cheapBuilder: true,
      hasContactForm: false,
      inCrux: false,
    });
    expect(result.websiteFitScore).toBe(100);
    expect(result.scoreBreakdown.website_unreachable).toBe(55);
    expect(result.priority).toBe("hot");
  });

  it("discards inactive businesses", () => {
    const result = computeOpportunityScore({ ...base, isActive: false });
    expect(result.opportunityScore).toBe(0);
    expect(result.scoreBreakdown).toEqual({ inactive: -100 });
  });
});
