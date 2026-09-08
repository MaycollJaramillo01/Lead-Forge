import { discoverFromDirectorySources, type DirectorySource } from "./directoryEngine";
import { parseJsonArrayEnv } from "./scrapeFetch";
import type { DiscoveryParams, DiscoveryProvider, NormalizedLead } from "./types";

/**
 * Public license/registration search results — state contractor license
 * boards (roofing, HVAC, plumbing, general contractors), county business
 * tax receipt search, and similar government registries. These are public
 * record pages explicitly built for search, not private data, and (unlike
 * OSM) an active listing implies the business is currently licensed/active —
 * closing the "estado comercial" gap called out in
 * docs/descripcion-integral-plataforma-leadforge.md section 12.6.
 *
 * Only point this at pages that return results for an anonymous GET
 * request — no login, no CAPTCHA. Respect the portal's robots.txt (enforced
 * automatically by fetchPublicPage) and re-check its terms of use before
 * enabling a new source; some license boards restrict bulk/automated use.
 *
 * Under development: ships with zero sources (LICENSE_REGISTRY_SOURCES
 * unset -> no-op). See docs/no-api-scraping.md for the config format.
 */
export const licenseRegistryProvider: DiscoveryProvider = {
  name: "license_registry",
  async discover(p: DiscoveryParams): Promise<NormalizedLead[]> {
    const sources = parseJsonArrayEnv<DirectorySource>("LICENSE_REGISTRY_SOURCES");
    if (!sources.length) return [];
    return discoverFromDirectorySources(sources, "license_registry", {
      industry: p.industry,
      city: p.city,
      state: p.state,
      zip: p.zip,
      country: p.country,
    });
  },
};
