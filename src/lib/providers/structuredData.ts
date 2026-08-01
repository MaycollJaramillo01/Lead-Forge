import * as cheerio from "cheerio";
import { industryMatchesText } from "@/lib/industry/map";
import { logUsage, requestHash } from "@/lib/usage/log";
import { fetchPublicPage, parseJsonArrayEnv, politeDelay } from "./scrapeFetch";
import type { DiscoveryParams, DiscoveryProvider, NormalizedLead } from "./types";

export interface StructuredDataSeed {
  /** Fetch this exact page and extract structured business data from it. */
  url?: string;
  /** Or crawl this site's /sitemap.xml and extract from listing-like URLs it finds. */
  sitemapRoot?: string;
  /** Only fires for tasks matching this city/state; omit for an unscoped seed. */
  city?: string;
  state?: string;
}

export interface StructuredBusiness {
  name: string;
  phone: string;
  website: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  category: string;
  sourceUrl: string;
}

/** schema.org @type (lowercased) -> LeadForge industry slug, for the common LocalBusiness subtypes. */
const SCHEMA_TYPE_TO_INDUSTRY: Record<string, string> = {
  roofingcontractor: "roofing",
  hvacbusiness: "hvac",
  plumber: "plumbing",
  housepainter: "painting",
  landscaping: "landscaping",
  drycleaningorlaundry: "cleaning",
  generalcontractor: "contractors",
  homeandconstructionbusiness: "contractors",
  restaurant: "restaurants",
  foodestablishment: "restaurants",
  cafeorcoffeeshop: "restaurants",
  fastfoodrestaurant: "restaurants",
  hairsalon: "beauty",
  beautysalon: "beauty",
  dentist: "dental",
  autorepair: "auto_repair",
  automotivebusiness: "auto_repair",
};

const GENERIC_TYPES = new Set(["localbusiness", "organization"]);

function flattenJsonLd(node: unknown, out: Record<string, unknown>[]): void {
  if (Array.isArray(node)) {
    node.forEach((n) => flattenJsonLd(n, out));
    return;
  }
  if (!node || typeof node !== "object") return;
  const obj = node as Record<string, unknown>;
  if (Array.isArray(obj["@graph"])) {
    flattenJsonLd(obj["@graph"], out);
    return;
  }
  out.push(obj);
}

/** Pure: extract schema.org LocalBusiness/Organization JSON-LD blocks from a page. Unit-tested. */
export function extractJsonLdBusinesses(html: string, pageUrl: string): StructuredBusiness[] {
  const $ = cheerio.load(html);
  const found: Record<string, unknown>[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).contents().text();
    if (!raw?.trim()) return;
    try {
      flattenJsonLd(JSON.parse(raw), found);
    } catch {
      // Malformed JSON-LD is common on third-party pages; skip this block only.
    }
  });

  const out: StructuredBusiness[] = [];
  for (const obj of found) {
    const rawType = obj["@type"];
    const types = (Array.isArray(rawType) ? rawType : [rawType]).map((t) => String(t ?? "").toLowerCase());
    if (!types.some((t) => t === "localbusiness" || t === "organization" || t in SCHEMA_TYPE_TO_INDUSTRY)) continue;
    const name = String(obj.name ?? "").trim();
    if (!name) continue;
    const addr = obj.address && typeof obj.address === "object" ? (obj.address as Record<string, unknown>) : {};
    const telephone = String(obj.telephone ?? obj.phone ?? "").trim();
    out.push({
      name,
      phone: telephone,
      website: String(obj.url ?? pageUrl).trim(),
      address: String(addr.streetAddress ?? "").trim(),
      city: String(addr.addressLocality ?? "").trim(),
      state: String(addr.addressRegion ?? "").trim(),
      zip: String(addr.postalCode ?? "").trim(),
      category: types.find((t) => !GENERIC_TYPES.has(t)) ?? types[0] ?? "",
      sourceUrl: pageUrl,
    });
  }
  return out;
}

/** Pure: h-card microformat entries, a fallback for pages that skip JSON-LD. Unit-tested. */
export function extractHCardBusinesses(html: string, pageUrl: string): StructuredBusiness[] {
  const $ = cheerio.load(html);
  const out: StructuredBusiness[] = [];
  $(".h-card").each((_, el) => {
    const card = $(el);
    const name = card.find(".p-name").first().text().trim() || card.find(".p-org").first().text().trim();
    if (!name) return;
    const href = card.find(".u-url").first().attr("href");
    let website = pageUrl;
    if (href) {
      try {
        website = new URL(href, pageUrl).toString();
      } catch {
        website = pageUrl;
      }
    }
    out.push({
      name,
      phone: card.find(".p-tel").first().text().trim(),
      website,
      address: card.find(".p-street-address").first().text().trim(),
      city: card.find(".p-locality").first().text().trim(),
      state: card.find(".p-region").first().text().trim(),
      zip: card.find(".p-postal-code").first().text().trim(),
      category: card.find(".p-category").first().text().trim(),
      sourceUrl: pageUrl,
    });
  });
  return out;
}

/** Pure: sitemap.xml / sitemap index -> child URLs (one level of nested indexes). Unit-tested. */
export function extractSitemapUrls(xml: string): string[] {
  const $ = cheerio.load(xml, { xmlMode: true });
  return $("url > loc, sitemap > loc")
    .map((_, el) => $(el).text().trim())
    .get()
    .filter(Boolean);
}

/** Resolve which industry a scraped business belongs to; null when it can't be determined. */
function resolveIndustrySlug(business: StructuredBusiness, requestedSlug: string): string | null {
  const mapped = SCHEMA_TYPE_TO_INDUSTRY[business.category];
  if (mapped) return mapped === requestedSlug ? requestedSlug : null;
  return industryMatchesText(requestedSlug, business.category, business.name) ? requestedSlug : null;
}

const LISTING_PATH_HINTS = ["business", "listing", "member", "company", "directory", "vendor", "provider"];
const MAX_SITEMAP_URLS_PER_ROOT = 25;

function toLead(b: StructuredBusiness, industrySlug: string, country: "US" | "GB"): NormalizedLead {
  return {
    source: "structured_data",
    source_id: b.sourceUrl || requestHash({ name: b.name, phone: b.phone, zip: b.zip }),
    business_name: b.name,
    category: b.category,
    industry: industrySlug,
    address: b.address,
    city: b.city,
    state: b.state,
    zip: b.zip,
    country,
    phone: b.phone,
    website: b.website,
    email: "",
    latitude: "",
    longitude: "",
    raw_tags: { category: b.category, sourceUrl: b.sourceUrl },
    captured_at: new Date().toISOString(),
  };
}

/**
 * Discovers businesses from operator-configured pages/sites that publish
 * schema.org JSON-LD or h-card markup — a documented web standard, not a
 * guessed page template. Under development: ships with zero seeds
 * (STRUCTURED_DATA_SOURCES unset -> no-op); add seeds once you've picked
 * real directory sites for your markets.
 */
export const structuredDataProvider: DiscoveryProvider = {
  name: "structured_data",
  async discover(p: DiscoveryParams): Promise<NormalizedLead[]> {
    const seeds = parseJsonArrayEnv<StructuredDataSeed>("STRUCTURED_DATA_SOURCES").filter((seed) => {
      const cityOk = !seed.city || !p.city || seed.city.toLowerCase() === p.city.toLowerCase();
      const stateOk = !seed.state || !p.state || seed.state.toLowerCase() === p.state.toLowerCase();
      return (seed.url || seed.sitemapRoot) && cityOk && stateOk;
    });
    if (!seeds.length) return [];

    const pageUrls = new Set<string>();
    for (const seed of seeds) {
      if (seed.url) pageUrls.add(seed.url);
      if (!seed.sitemapRoot) continue;
      const sitemapUrl = new URL("/sitemap.xml", seed.sitemapRoot).toString();
      const sitemap = await fetchPublicPage(sitemapUrl);
      await logUsage({ provider: "structured_data", endpoint: "sitemap", httpStatus: sitemap ? 200 : 0 });
      if (!sitemap) continue;
      const urls = extractSitemapUrls(sitemap.body);
      const matched = urls.filter((u) => LISTING_PATH_HINTS.some((hint) => u.toLowerCase().includes(hint)));
      (matched.length ? matched : urls).slice(0, MAX_SITEMAP_URLS_PER_ROOT).forEach((u) => pageUrls.add(u));
    }

    const leads: NormalizedLead[] = [];
    for (const url of pageUrls) {
      const page = await fetchPublicPage(url);
      await logUsage({ provider: "structured_data", endpoint: "page", httpStatus: page ? 200 : 0 });
      if (page) {
        const businesses = [
          ...extractJsonLdBusinesses(page.body, page.finalUrl),
          ...extractHCardBusinesses(page.body, page.finalUrl),
        ];
        for (const business of businesses) {
          const industrySlug = resolveIndustrySlug(business, p.industry);
          if (!industrySlug) continue;
          leads.push(toLead(business, industrySlug, p.country ?? "US"));
        }
      }
      await politeDelay();
    }
    return leads;
  },
};
