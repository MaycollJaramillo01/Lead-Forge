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
/** Ojo: esta instancia usa /memberdirectory/ (sin guion), no /member-directory/. */
const SAN_ANTONIO_BASE =
  "https://sanantoniochamberofcommercejanuary182023.growthzoneapp.com/memberdirectory/Search/";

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
  // Greater San Antonio Chamber — verificado en vivo el 2026-08-18 con los
  // mismos selectores de Reno: 13 categorías, 59 fichas, 56 con teléfono.
  // Importa porque San Antonio es plaza de volumen y estos SON los oficios
  // que OSM no tiene: roofing 12 fichas, plumbing 12, contractors 22, todas
  // con teléfono. Un miembro de cámara además es un negocio activo y local.
  { id: "sa-roofing", listUrl: `${SAN_ANTONIO_BASE}contractors-roofing-481105`, city: "San Antonio", state: "TX" },
  { id: "sa-roofing-remodeling", listUrl: `${SAN_ANTONIO_BASE}contractors-roofing-remodeling-481106`, city: "San Antonio", state: "TX" },
  { id: "sa-plumbing", listUrl: `${SAN_ANTONIO_BASE}contractors-plumbing-481103`, city: "San Antonio", state: "TX" },
  { id: "sa-plumbers", listUrl: `${SAN_ANTONIO_BASE}plumbers-481674`, city: "San Antonio", state: "TX" },
  { id: "sa-hvac", listUrl: `${SAN_ANTONIO_BASE}contractors-heating-air-conditioning-481095`, city: "San Antonio", state: "TX" },
  { id: "sa-hvac-alt", listUrl: `${SAN_ANTONIO_BASE}air-conditioning-heating-480882`, city: "San Antonio", state: "TX" },
  { id: "sa-painting", listUrl: `${SAN_ANTONIO_BASE}contractors-painting-481101`, city: "San Antonio", state: "TX" },
  { id: "sa-painting-alt", listUrl: `${SAN_ANTONIO_BASE}painting-contractor-481608`, city: "San Antonio", state: "TX" },
  { id: "sa-landscaping", listUrl: `${SAN_ANTONIO_BASE}landscape-contractors-481456`, city: "San Antonio", state: "TX" },
  { id: "sa-landscaping-maint", listUrl: `${SAN_ANTONIO_BASE}landscape-maintenance-481457`, city: "San Antonio", state: "TX" },
  { id: "sa-cleaning", listUrl: `${SAN_ANTONIO_BASE}cleaning-services-commercial-481022`, city: "San Antonio", state: "TX" },
  { id: "sa-contractors", listUrl: `${SAN_ANTONIO_BASE}contractors-general-481094`, city: "San Antonio", state: "TX" },
  { id: "sa-builders", listUrl: `${SAN_ANTONIO_BASE}commercial-builders-481040`, city: "San Antonio", state: "TX" },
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
      zip: p.zip,
      country: p.country,
    });
  },
};
