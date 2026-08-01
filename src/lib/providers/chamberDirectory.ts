import { discoverFromDirectorySources, type DirectorySource } from "./directoryEngine";
import { parseJsonArrayEnv } from "./scrapeFetch";
import type { DiscoveryParams, DiscoveryProvider, NormalizedLead } from "./types";

/**
 * Chamber of Commerce / trade-association member directories. A large share
 * of small-town US chambers run their member directory on one of a handful
 * of SaaS templates (ChamberMaster/GrowthZone, MemberClicks), so one
 * selector config per chamber — configured here, not hardcoded — covers a
 * directory that is by construction almost entirely local independent
 * businesses (chains rarely join a local chamber as a "member").
 *
 * Under development: ships with zero sources (CHAMBER_DIRECTORY_SOURCES
 * unset -> no-op). Add one entry per chamber directory you want scraped,
 * with real CSS selectors for that chamber's page — see docs/no-api-scraping.md.
 */
export const chamberDirectoryProvider: DiscoveryProvider = {
  name: "chamber_directory",
  async discover(p: DiscoveryParams): Promise<NormalizedLead[]> {
    const sources = parseJsonArrayEnv<DirectorySource>("CHAMBER_DIRECTORY_SOURCES");
    if (!sources.length) return [];
    return discoverFromDirectorySources(sources, "chamber_directory", {
      industry: p.industry,
      city: p.city,
      state: p.state,
      country: p.country,
    });
  },
};
