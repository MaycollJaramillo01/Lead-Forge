import * as cheerio from "cheerio";
import { industryMatchesText } from "@/lib/industry/map";
import { logUsage, requestHash } from "@/lib/usage/log";
import { fetchPublicPage, parseJsonArrayEnv, politeDelay } from "./scrapeFetch";
import type { DiscoveryParams, DiscoveryProvider, NormalizedLead, SupportedCountry } from "./types";

export interface StructuredDataSeed {
  /** Fetch this exact page and extract structured business data from it. */
  url?: string;
  /** Or crawl this site's /sitemap.xml and extract from listing-like URLs it finds. */
  sitemapRoot?: string;
  /**
   * Host de una cámara sobre GrowthZone/ChamberMaster (p. ej.
   * "micamara.growthzoneapp.com"). Se descubren sus categorías solas, así que
   * sembrar una cámara entera cuesta una línea. Es la vía recomendada.
   */
  chamberHost?: string;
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
      // The directory page is not the business's website. Treat it as source
      // provenance only when schema.org does not publish an explicit URL.
      website: String(obj.url ?? "").trim(),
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
    let website = "";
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

const SCHEMA_TYPE_URL = /schema\.org\/(\w+)/i;

/**
 * Pure: schema.org microdata (itemscope/itemtype/itemprop attributes) — the
 * format GrowthZone/ChamberMaster chamber-of-commerce directories use across
 * 3,000+ chamber sites (verified against a real chamber directory's HTML),
 * so this one function reaches all of them once given a listing-page URL —
 * no per-chamber CSS selectors. Unit-tested.
 */
export function extractMicrodataBusinesses(html: string, pageUrl: string): StructuredBusiness[] {
  const $ = cheerio.load(html);
  const out: StructuredBusiness[] = [];
  $("[itemscope][itemtype]").each((_, el) => {
    const scope = $(el);
    const types = (scope.attr("itemtype") ?? "")
      .split(/\s+/)
      .map((t) => (t.match(SCHEMA_TYPE_URL)?.[1] ?? "").toLowerCase())
      .filter(Boolean);
    if (!types.some((t) => t === "localbusiness" || t === "organization" || t in SCHEMA_TYPE_TO_INDUSTRY)) return;

    // .find() also reaches itemprops of a nested itemscope (e.g. a PostalAddress
    // inside this LocalBusiness) — fine here since a directory card has exactly
    // one address, but it's why this stays a single first()-per-prop lookup
    // rather than a strict microdata-scope walker.
    const prop = (itemprop: string): string => {
      const node = scope.find(`[itemprop="${itemprop}"]`).first();
      return (node.attr("content") ?? node.text()).trim();
    };
    const propHref = (itemprop: string): string =>
      scope.find(`[itemprop="${itemprop}"]`).first().attr("href")?.trim() ?? "";

    const name = prop("name");
    if (!name) return;

    // Sites (GrowthZone included) often point `url` at their own profile page
    // and `sameAs` at the business's real external site — prefer sameAs, and
    // drop whichever resolves back to this same page's own host.
    let website = propHref("sameAs") || prop("sameAs") || propHref("url") || prop("url");
    if (website) {
      try {
        const resolved = new URL(website, pageUrl);
        website = resolved.hostname === new URL(pageUrl).hostname ? "" : resolved.toString();
      } catch {
        website = "";
      }
    }

    out.push({
      name,
      phone: prop("telephone"),
      website,
      address: prop("streetAddress"),
      city: prop("addressLocality"),
      state: prop("addressRegion"),
      zip: prop("postalCode"),
      category: types.find((t) => !GENERIC_TYPES.has(t)) ?? types[0] ?? "",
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

/**
 * Pure: dado el índice de un directorio GrowthZone/ChamberMaster, devuelve las
 * URLs de página-resultado de cada categoría.
 *
 * Es el mecanismo que hace escalable el método: GrowthZone corre +3.000
 * cámaras (también canadienses) con la MISMA plantilla, así que sembrar una
 * cámara nueva se reduce a agregar su nombre de host — las categorías se
 * descubren solas. Verificado en vivo: Michigan West Coast 34 categorías,
 * Council Bluffs 19, y la primera categoría probada devolvió 12 negocios,
 * los 12 con teléfono.
 *
 * El path del directorio varía por cámara (`/member-directory` con guion o
 * `/memberdirectory` sin él), por eso se acepta cualquiera de los dos.
 */
export function extractChamberCategoryUrls(html: string, baseUrl: string): string[] {
  const $ = cheerio.load(html);
  const out = new Set<string>();
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    if (!href || !/\/member-?directory\/Search\/[a-z0-9-]+-\d+/i.test(href)) return;
    try {
      const resolved = new URL(href, baseUrl);
      // Sin querystring: `?cid=` acota a una subcategoría y multiplicaría
      // las páginas sin sumar negocios nuevos.
      resolved.search = "";
      out.add(resolved.toString());
    } catch {
      // Enlace malformado en HTML de terceros; se ignora solo ese.
    }
  });
  return [...out];
}

/** Resolve which industry a scraped business belongs to; null when it can't be determined. */
function resolveIndustrySlug(business: StructuredBusiness, requestedSlug: string): string | null {
  const mapped = SCHEMA_TYPE_TO_INDUSTRY[business.category];
  if (mapped) return mapped === requestedSlug ? requestedSlug : null;
  return industryMatchesText(requestedSlug, business.category, business.name) ? requestedSlug : null;
}

const LISTING_PATH_HINTS = ["business", "listing", "member", "company", "directory", "vendor", "provider"];
const MAX_SITEMAP_URLS_PER_ROOT = 25;
/** Tope por cámara: las medidas tienen 19–34 categorías, y cada una es un fetch. */
const MAX_CHAMBER_CATEGORIES = 40;

function toLead(b: StructuredBusiness, industrySlug: string, country: SupportedCountry): NormalizedLead {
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
 * San Antonio Chamber of Commerce (TX), Automotive & Marine > Auto Repair &
 * Service category — fetched live during research and confirmed to carry
 * real schema.org LocalBusiness microdata (e.g. "Principle BMW of San
 * Antonio", real phone/address/website). One concrete, verified seed so
 * this provider does something out of the box.
 */
/**
 * Cámaras sembradas por host: sus categorías se descubren solas. Todas
 * verificadas en vivo — el índice responde y sus categorías devuelven
 * negocios con microdata (Michigan West Coast: 34 categorías, primera probada
 * con 12 negocios y 12 teléfonos; Council Bluffs: 19 categorías).
 *
 * Para sumar una cámara nueva basta una línea más acá o una entrada en
 * STRUCTURED_DATA_SOURCES. GrowthZone/ChamberMaster corre +3.000 cámaras con
 * esta misma plantilla, incluidas canadienses, así que este es el camino para
 * salir de la dependencia de una sola fuente fuera de EE. UU.
 */
const DEFAULT_STRUCTURED_DATA_SOURCES: StructuredDataSeed[] = [
  {
    url: "https://sanantoniochamberofcommercejanuary182023.growthzoneapp.com/memberdirectory/Search/automotive-marine-576820?cid=480938",
    city: "San Antonio",
    state: "TX",
  },
  { chamberHost: "michiganwestcoastchamberofcommerce.growthzoneapp.com", city: "Holland", state: "MI" },
  { chamberHost: "councilbluffsareachamberofcommerce.growthzoneapp.com", city: "Council Bluffs", state: "IA" },
];

/**
 * Discovers businesses from pages/sites that publish schema.org JSON-LD,
 * microdata, or h-card markup — documented web standards, not a guessed page
 * template. Chamber-of-commerce directories on GrowthZone/ChamberMaster
 * (3,000+ chambers) publish LocalBusiness microdata, so one seed URL per
 * chamber category page reaches all of them with no per-chamber CSS
 * selectors. Ships with DEFAULT_STRUCTURED_DATA_SOURCES (real,
 * live-verified) so this fires with zero setup;
 * STRUCTURED_DATA_SOURCES adds more seeds on top — see docs/no-api-scraping.md.
 */
export const structuredDataProvider: DiscoveryProvider = {
  name: "structured_data",
  async discover(p: DiscoveryParams): Promise<NormalizedLead[]> {
    if (!p.city && !p.state && !p.zip) return [];
    const configured = [...DEFAULT_STRUCTURED_DATA_SOURCES, ...parseJsonArrayEnv<StructuredDataSeed>("STRUCTURED_DATA_SOURCES")];
    const seeds = configured.filter((seed) => {
      const cityOk = !seed.city || Boolean(p.city && seed.city.toLowerCase() === p.city.toLowerCase());
      const stateOk = !seed.state || Boolean(p.state && seed.state.toLowerCase() === p.state.toLowerCase());
      return (seed.url || seed.sitemapRoot || seed.chamberHost) && cityOk && stateOk;
    });
    if (!seeds.length) return [];

    const pageUrls = new Map<string, StructuredDataSeed>();
    for (const seed of seeds) {
      if (seed.url) pageUrls.set(seed.url, seed);

      if (seed.chamberHost) {
        // El path del índice varía por cámara; se prueban ambos y se usa el
        // primero que responda.
        for (const path of ["/member-directory", "/memberdirectory"]) {
          const index = await fetchPublicPage(`https://${seed.chamberHost}${path}`);
          await logUsage({ provider: "structured_data", endpoint: "chamber_index", httpStatus: index ? 200 : 0 });
          if (!index) continue;
          const categories = extractChamberCategoryUrls(index.body, index.finalUrl);
          categories.slice(0, MAX_CHAMBER_CATEGORIES).forEach((u) => pageUrls.set(u, seed));
          if (categories.length) break;
        }
      }

      if (!seed.sitemapRoot) continue;
      const sitemapUrl = new URL("/sitemap.xml", seed.sitemapRoot).toString();
      const sitemap = await fetchPublicPage(sitemapUrl);
      await logUsage({ provider: "structured_data", endpoint: "sitemap", httpStatus: sitemap ? 200 : 0 });
      if (!sitemap) continue;
      const urls = extractSitemapUrls(sitemap.body);
      const matched = urls.filter((u) => LISTING_PATH_HINTS.some((hint) => u.toLowerCase().includes(hint)));
      (matched.length ? matched : urls)
        .slice(0, MAX_SITEMAP_URLS_PER_ROOT)
        .forEach((u) => pageUrls.set(u, seed));
    }

    const leads: NormalizedLead[] = [];
    for (const [url, seed] of pageUrls) {
      const page = await fetchPublicPage(url);
      await logUsage({ provider: "structured_data", endpoint: "page", httpStatus: page ? 200 : 0 });
      if (page) {
        const businesses = [
          ...extractJsonLdBusinesses(page.body, page.finalUrl),
          ...extractHCardBusinesses(page.body, page.finalUrl),
          ...extractMicrodataBusinesses(page.body, page.finalUrl),
        ];
        for (const business of businesses) {
          const industrySlug = resolveIndustrySlug(business, p.industry);
          if (!industrySlug) continue;
          const evidencedCity = business.city || seed.city || "";
          const evidencedState = business.state || seed.state || "";
          if (p.city && (!evidencedCity || evidencedCity.toLowerCase() !== p.city.toLowerCase())) continue;
          if (p.state && (!evidencedState || evidencedState.toLowerCase() !== p.state.toLowerCase())) continue;
          if (p.zip && (!business.zip || business.zip.replace(/\s+/g, "").toLowerCase() !== p.zip.replace(/\s+/g, "").toLowerCase())) continue;
          leads.push(toLead(business, industrySlug, p.country ?? "US"));
        }
      }
      await politeDelay();
    }
    return leads;
  },
};
