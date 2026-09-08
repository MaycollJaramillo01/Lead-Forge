import type { DiscoveryParams } from "./types";

export type PersistentDiscoverySource =
  | "openstreetmap"
  | "geoapify"
  | "structured_data"
  | "chamber_directory"
  | "license_registry"
  | "business_feed";

export const OSM_BLIND_US_INDUSTRIES = new Set([
  "roofing",
  "hvac",
  "plumbing",
  "painting",
  "flooring",
  "remodeling",
  "framing",
  "landscaping",
  "contractors",
  "cleaning",
  "junk_car_removal",
  "moving_hauling",
  "tax_prep",
  "money_services",
]);

const PUBLIC_DIRECTORY_SOURCES: PersistentDiscoverySource[] = [
  "structured_data",
  "chamber_directory",
  "license_registry",
  "business_feed",
];

const GEOAPIFY_INDUSTRIES = new Set([
  "restaurants",
  "beauty",
  "dental",
  "auto_repair",
  "hvac",
  "plumbing",
  "roofing",
]);

export interface DiscoveryPlan {
  strategy: "osm_dense" | "directory_first";
  primary: PersistentDiscoverySource[];
  fallback: PersistentDiscoverySource[];
  allSources: PersistentDiscoverySource[];
}

export interface DiscoveryCapabilities {
  geoapify: boolean;
}

export function discoveryCapabilitiesFromEnv(): DiscoveryCapabilities {
  return { geoapify: Boolean(process.env.GEOAPIFY_API_KEY?.trim()) };
}

/**
 * Routes by both market and vertical. OSM is the primary source for dense
 * categories and for countries where trade tagging is reliable. US trades use
 * higher-intent directories/registries first, with OSM retained as a fallback.
 */
export function buildDiscoveryPlan(
  params: DiscoveryParams,
  capabilities: DiscoveryCapabilities = discoveryCapabilitiesFromEnv(),
): DiscoveryPlan {
  const geoapify = capabilities.geoapify && GEOAPIFY_INDUSTRIES.has(params.industry)
    ? ["geoapify" as const]
    : [];
  const directoryFirst = (params.country ?? "US") === "US" &&
    OSM_BLIND_US_INDUSTRIES.has(params.industry);

  const primary: PersistentDiscoverySource[] = directoryFirst
    ? [...PUBLIC_DIRECTORY_SOURCES, ...geoapify]
    : ["openstreetmap", ...geoapify];
  const fallback: PersistentDiscoverySource[] = directoryFirst ? ["openstreetmap"] : [];

  return {
    strategy: directoryFirst ? "directory_first" : "osm_dense",
    primary,
    fallback,
    allSources: [...new Set([...primary, ...fallback])],
  };
}
