import * as cheerio from "cheerio";
import { industryMatchesText } from "@/lib/industry/map";
import { logUsage } from "@/lib/usage/log";
import { fetchPublicPage, politeDelay } from "./scrapeFetch";
import type { NormalizedLead, SupportedCountry } from "./types";

/**
 * Config for one HTML directory listing (a Chamber of Commerce member list,
 * a license-board search result page, or any other paginated business
 * table) — every field is a CSS selector, no code change needed per source.
 * This is the shared engine behind the chamber-directory and
 * license-registry providers; it has no built-in sources, only the
 * mechanics to scrape one once you supply real selectors for a real page.
 */
export interface DirectorySource {
  id: string;
  listUrl: string;
  /** Selector for one repeating row/card in the listing. */
  rowSelector: string;
  nameSelector: string;
  phoneSelector?: string;
  /** Selector for an <a> whose href is the business's own website. */
  websiteSelector?: string;
  addressSelector?: string;
  citySelector?: string;
  stateSelector?: string;
  zipSelector?: string;
  categorySelector?: string;
  /** Selector for an <a> whose href is this row's own detail page (used as source_id). */
  linkSelector?: string;
  /** Selector for the "next page" link; omit for a single-page source. */
  nextPageSelector?: string;
  /** Hard-capped at HARD_MAX_PAGES regardless of this value. */
  maxPages?: number;
  /** Only fires for tasks matching this city/state; omit for an unscoped source. */
  city?: string;
  state?: string;
  country?: SupportedCountry;
}

export interface DirectoryEntry {
  name: string;
  phone: string;
  website: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  category: string;
  detailUrl: string;
}

const HARD_MAX_PAGES = 8;

/** Pure: extract directory rows from one listing page per a source's selectors. Unit-tested. */
export function parseDirectoryPage(html: string, baseUrl: string, source: DirectorySource): DirectoryEntry[] {
  const $ = cheerio.load(html);
  const text = (row: ReturnType<typeof $>, selector?: string): string =>
    selector ? row.find(selector).first().text().trim() : "";
  const href = (row: ReturnType<typeof $>, selector: string | undefined): string => {
    if (!selector) return "";
    const raw = row.find(selector).first().attr("href");
    if (!raw) return "";
    try {
      return new URL(raw, baseUrl).toString();
    } catch {
      return "";
    }
  };

  const out: DirectoryEntry[] = [];
  $(source.rowSelector).each((_, el) => {
    const row = $(el);
    const name = text(row, source.nameSelector);
    if (!name) return;
    out.push({
      name,
      phone: text(row, source.phoneSelector),
      website: href(row, source.websiteSelector),
      address: text(row, source.addressSelector),
      city: text(row, source.citySelector) || source.city || "",
      state: text(row, source.stateSelector) || source.state || "",
      zip: text(row, source.zipSelector),
      category: text(row, source.categorySelector),
      detailUrl: href(row, source.linkSelector) || href(row, source.websiteSelector),
    });
  });
  return out;
}

/** Pure: resolve a listing page's "next page" link, if any. Unit-tested. */
export function resolveNextPage(html: string, baseUrl: string, selector: string | undefined): string | null {
  if (!selector) return null;
  const $ = cheerio.load(html);
  const href = $(selector).first().attr("href");
  if (!href) return null;
  try {
    return new URL(href, baseUrl).toString();
  } catch {
    return null;
  }
}

/** Fetch + paginate one configured directory source (bounded, polite, robots-aware via fetchPublicPage). */
export async function scrapeDirectorySource(source: DirectorySource, providerName: string): Promise<DirectoryEntry[]> {
  const cap = Math.max(1, Math.min(HARD_MAX_PAGES, source.maxPages ?? 3));
  const entries: DirectoryEntry[] = [];
  let url: string | null = source.listUrl;
  for (let page = 0; url && page < cap; page += 1) {
    const fetched = await fetchPublicPage(url);
    await logUsage({ provider: providerName, endpoint: "list", httpStatus: fetched ? 200 : 0 });
    if (!fetched) break;
    entries.push(...parseDirectoryPage(fetched.body, fetched.finalUrl, source));
    url = resolveNextPage(fetched.body, fetched.finalUrl, source.nextPageSelector);
    if (url) await politeDelay();
  }
  return entries;
}

/** Runs every source that matches the task's city/state + industry, merged into NormalizedLeads. */
export async function discoverFromDirectorySources(
  sources: DirectorySource[],
  providerName: string,
  params: { industry: string; city?: string; state?: string; zip?: string; country?: SupportedCountry },
): Promise<NormalizedLead[]> {
  if (!params.city && !params.state && !params.zip) return [];
  const matching = sources.filter((s) => {
    // A location-scoped directory cannot satisfy a ZIP/coordinate-only task:
    // without a matching city/state there is no evidence it is inside the
    // requested area. Unscoped sources remain available globally.
    const cityOk = !s.city || Boolean(params.city && s.city.toLowerCase() === params.city.toLowerCase());
    const stateOk = !s.state || Boolean(params.state && s.state.toLowerCase() === params.state.toLowerCase());
    return s.id && s.listUrl && s.rowSelector && s.nameSelector && cityOk && stateOk;
  });

  const now = new Date().toISOString();
  const leads: NormalizedLead[] = [];
  for (const source of matching) {
    const entries = await scrapeDirectorySource(source, providerName);
    for (const entry of entries) {
      if (!industryMatchesText(params.industry, entry.category, entry.name)) continue;
      const evidencedCity = entry.city || source.city || "";
      const evidencedState = entry.state || source.state || "";
      if (params.city && (!evidencedCity || evidencedCity.toLowerCase() !== params.city.toLowerCase())) continue;
      if (params.state && (!evidencedState || evidencedState.toLowerCase() !== params.state.toLowerCase())) continue;
      if (params.zip && (!entry.zip || entry.zip.replace(/\s+/g, "").toLowerCase() !== params.zip.replace(/\s+/g, "").toLowerCase())) continue;
      leads.push({
        source: providerName,
        source_id: entry.detailUrl || `${source.id}:${entry.name}:${entry.zip}`,
        business_name: entry.name,
        category: entry.category,
        industry: params.industry,
        address: entry.address,
        city: entry.city,
        state: entry.state,
        zip: entry.zip,
        country: source.country ?? params.country ?? "US",
        phone: entry.phone,
        website: entry.website,
        email: "",
        latitude: "",
        longitude: "",
        raw_tags: { sourceId: source.id, detailUrl: entry.detailUrl },
        captured_at: now,
      });
    }
  }
  return leads;
}
