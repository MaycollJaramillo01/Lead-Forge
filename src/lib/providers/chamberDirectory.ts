import { discoverFromDirectorySources, type DirectorySource } from "./directoryEngine";
import { parseJsonArrayEnv } from "./scrapeFetch";
import type { DiscoveryParams, DiscoveryProvider, NormalizedLead } from "./types";

/** Selectors shared by every GrowthZone/ChamberMaster chamber (verified live against Reno-Sparks and San Antonio). */
const GROWTHZONE_SELECTORS = {
  rowSelector: ".card.gz-directory-card",
  nameSelector: ".gz-card-title",
  phoneSelector: '[itemprop="telephone"]',
  websiteSelector: ".gz-card-website a",
  addressSelector: '[itemprop="streetAddress"]',
  citySelector: '[itemprop="addressLocality"]',
  stateSelector: '[itemprop="addressRegion"]',
  zipSelector: '[itemprop="postalCode"]',
  categorySelector: ".gz-card-cat .gz-cat",
  linkSelector: ".gz-card-title a",
} as const;

const RENO_BASE = "https://renosparkschamberofcommerce.growthzoneapp.com/member-directory/Search/";

/**
 * Reno-Sparks Chamber of Commerce (NV), one category URL per LeadForge
 * industry — every one of these was fetched live during research and
 * returned real GrowthZone business cards (roofing: 2, contractors: 13,
 * plumbing: 6, hvac: 2, painting: 4, landscaping: 4, cleaning: 4). Not a
 * synthetic example: this is what "the methods we integrated" scrapes today
 * with zero extra configuration.
 */
const DEFAULT_CHAMBER_SOURCES: DirectorySource[] = [
  { id: "reno-sparks-roofing", listUrl: `${RENO_BASE}roofing-684999`, city: "Reno", state: "NV" },
  { id: "reno-sparks-contractors", listUrl: `${RENO_BASE}contractor-general-684758`, city: "Reno", state: "NV" },
  { id: "reno-sparks-plumbing", listUrl: `${RENO_BASE}contractor-plumbing-684762`, city: "Reno", state: "NV" },
  { id: "reno-sparks-hvac", listUrl: `${RENO_BASE}contractor-refrigeration-hvac-684763`, city: "Reno", state: "NV" },
  { id: "reno-sparks-painting", listUrl: `${RENO_BASE}contractor-painting-684760`, city: "Reno", state: "NV" },
  { id: "reno-sparks-landscaping", listUrl: `${RENO_BASE}landscaping-maintenance-installation-684884`, city: "Reno", state: "NV" },
  { id: "reno-sparks-cleaning", listUrl: `${RENO_BASE}commercial-cleaning-684749`, city: "Reno", state: "NV" },
].map((source) => ({ ...source, ...GROWTHZONE_SELECTORS, country: "US" as const }));

/**
 * Chamber of Commerce / trade-association member directories. A large share
 * of small-town US chambers run their member directory on one of a handful
 * of SaaS templates (ChamberMaster/GrowthZone, MemberClicks), so one
 * selector config per chamber — configured here, not hardcoded — covers a
 * directory that is by construction almost entirely local independent
 * businesses (chains rarely join a local chamber as a "member").
 *
 * Ships with DEFAULT_CHAMBER_SOURCES (real, live-verified, Reno-Sparks
 * Chamber of Commerce) so this fires with zero setup. CHAMBER_DIRECTORY_SOURCES
 * adds more chambers on top — see docs/no-api-scraping.md for the config
 * format and how to find another chamber's category URLs and cid values.
 */
export const chamberDirectoryProvider: DiscoveryProvider = {
  name: "chamber_directory",
  async discover(p: DiscoveryParams): Promise<NormalizedLead[]> {
    const sources = [...DEFAULT_CHAMBER_SOURCES, ...parseJsonArrayEnv<DirectorySource>("CHAMBER_DIRECTORY_SOURCES")];
    return discoverFromDirectorySources(sources, "chamber_directory", {
      industry: p.industry,
      city: p.city,
      state: p.state,
      country: p.country,
    });
  },
};
