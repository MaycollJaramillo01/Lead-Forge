/**
 * Transparent commercial-opportunity score.
 *
 * It ranks observable business need and contactability. It intentionally does
 * not use protected traits, surnames, inferred ethnicity, or personal data.
 */

export interface OpportunityScoreInput {
  industry: string;
  isActive: boolean | null;
  hasPhone: boolean;
  hasEmail: boolean;
  hasAddress: boolean;
  hasWebsite: boolean;
  websiteReachable: boolean | null;
  perfScore: number | null;
  isMobileFriendly: boolean | null;
  hasHttps: boolean | null;
  cheapBuilder: boolean | null;
  hasContactForm: boolean | null;
  inCrux: boolean | null;
  highCompetition?: boolean | null;
}

export interface OpportunityScoreResult {
  opportunityScore: number;
  websiteFitScore: number;
  adsFitScore: number;
  contactabilityScore: number;
  priority: "hot" | "warm" | "cold";
  recommendedService: "website" | "ads";
  scoreBreakdown: Record<string, number | string>;
}

const HIGH_VALUE_INDUSTRIES = new Set([
  "roofing",
  "hvac",
  "plumbing",
  "flooring",
  "remodeling",
  "dental",
  "auto_repair",
  "contractors",
]);

const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

export function computeOpportunityScore(
  input: OpportunityScoreInput,
): OpportunityScoreResult {
  if (input.isActive === false) {
    return {
      opportunityScore: 0,
      websiteFitScore: 0,
      adsFitScore: 0,
      contactabilityScore: 0,
      priority: "cold",
      recommendedService: "website",
      scoreBreakdown: { inactive: -100 },
    };
  }

  const breakdown: Record<string, number | string> = {};
  const highValue = HIGH_VALUE_INDUSTRIES.has(input.industry);

  let contactability = 0;
  if (input.hasPhone) {
    contactability += 55;
    breakdown.contact_phone = 55;
  }
  if (input.hasEmail) {
    contactability += 25;
    breakdown.contact_email = 25;
  }
  if (input.hasAddress) {
    contactability += 10;
    breakdown.contact_address = 10;
  }
  if (input.hasWebsite) {
    contactability += 10;
    breakdown.contact_website = 10;
  }
  contactability = clamp(contactability);

  let websiteFit = 0;
  if (!input.hasWebsite) {
    websiteFit += 65;
    breakdown.website_missing = 65;
  } else {
    if (input.websiteReachable === false) {
      websiteFit += 55;
      breakdown.website_unreachable = 55;
    }
    if (input.perfScore != null && input.perfScore < 0.65) {
      const points = Math.round(((0.65 - input.perfScore) / 0.65) * 25);
      websiteFit += points;
      breakdown.website_slow = points;
    }
    if (input.isMobileFriendly === false) {
      websiteFit += 15;
      breakdown.website_not_mobile = 15;
    }
    if (input.hasHttps === false) {
      websiteFit += 8;
      breakdown.website_no_https = 8;
    }
    if (input.cheapBuilder === true) {
      websiteFit += 10;
      breakdown.website_basic_builder = 10;
    }
    if (input.hasContactForm === false) {
      websiteFit += 7;
      breakdown.website_no_contact_form = 7;
    }
    if (input.inCrux === false) {
      websiteFit += 5;
      breakdown.website_low_visibility = 5;
    }
  }
  if (input.hasPhone) websiteFit += 12;
  if (input.hasEmail) websiteFit += 8;
  websiteFit += 5;
  if (highValue) {
    websiteFit += 10;
    breakdown.high_value_service = 10;
  }
  websiteFit = clamp(websiteFit);

  let adsFit = 0;
  adsFit += 15;
  if (input.hasPhone) adsFit += 25;
  if (input.hasEmail) adsFit += 15;
  if (input.hasWebsite && input.websiteReachable !== false) adsFit += 15;
  if (highValue) adsFit += 15;
  if (input.highCompetition === true) adsFit += 10;
  if (input.inCrux === false) adsFit += 10;
  if (input.hasContactForm === true) adsFit += 5;
  adsFit = clamp(adsFit);

  const recommendedService = websiteFit >= adsFit + 5 ? "website" : "ads";
  breakdown.recommended_service = recommendedService;
  breakdown.website_fit = websiteFit;
  breakdown.ads_fit = adsFit;
  breakdown.contactability = contactability;

  let opportunityScore = clamp(Math.max(websiteFit, adsFit) * 0.7 + contactability * 0.3);
  // A business that cannot be contacted is research, not a sales-ready lead.
  if (contactability < 30) opportunityScore = Math.min(opportunityScore, 49);

  const priority: OpportunityScoreResult["priority"] =
    opportunityScore >= 70 ? "hot" : opportunityScore >= 50 ? "warm" : "cold";

  return {
    opportunityScore,
    websiteFitScore: websiteFit,
    adsFitScore: adsFit,
    contactabilityScore: contactability,
    priority,
    recommendedService,
    scoreBreakdown: breakdown,
  };
}
