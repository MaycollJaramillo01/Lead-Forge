import axios from "axios";
import { getIndustry, industryMatchesText } from "@/lib/industry/map";
import { normalizeName, normalizeZip } from "@/lib/normalize";
import { logUsage, withinDailyBudget } from "@/lib/usage/log";
import type {
  DiscoveryParams,
  DiscoveryProvider,
  NormalizedLead,
  SupportedCountry,
} from "./types";

const BASE = "https://api.geoapify.com";

/** Industry slug → Geoapify Places category. Only mapped ones are queried. */
const GEOAPIFY_CATEGORIES: Record<string, string> = {
  restaurants: "catering.restaurant,catering.fast_food,catering.cafe",
  beauty: "service.beauty",
  dental: "healthcare.dentist",
  auto_repair: "service.vehicle.repair",
  hvac: "service",
  plumbing: "service",
  roofing: "service",
};

const GENERIC_SERVICE_INDUSTRIES = new Set(["hvac", "plumbing", "roofing"]);

function key(): string {
  const k = process.env.GEOAPIFY_API_KEY;
  if (!k) throw new Error("GEOAPIFY_API_KEY is not set");
  return k;
}

function sameToken(requested: string | undefined, ...actual: unknown[]): boolean {
  if (!requested) return true;
  const expected = normalizeName(requested);
  return actual.some((value) => normalizeName(String(value ?? "")) === expected);
}

function resultMatchesCountry(result: Record<string, unknown>, country: SupportedCountry): boolean {
  return sameToken(country, result.country_code);
}

function resultBbox(result: Record<string, unknown>): [number, number, number, number] | null {
  const bbox = result.bbox as Record<string, unknown> | undefined;
  if (!bbox) return null;
  const lat1 = Number(bbox.lat1);
  const lon1 = Number(bbox.lon1);
  const lat2 = Number(bbox.lat2);
  const lon2 = Number(bbox.lon2);
  if (![lat1, lon1, lat2, lon2].every(Number.isFinite)) return null;
  return [Math.min(lat1, lat2), Math.min(lon1, lon2), Math.max(lat1, lat2), Math.max(lon1, lon2)];
}

/** ZIP → bounding box [minLat, minLon, maxLat, maxLon] via Geoapify geocoder. */
export async function geocodeZip(
  zip: string,
  country: SupportedCountry = "US",
): Promise<[number, number, number, number] | null> {
  const url = `${BASE}/v1/geocode/search`;
  // No budget guard here: zip-only searches have no fallback geocoder, so
  // throttling this call would fail the whole task instead of degrading
  // gracefully. The Places call below is purely additive and is guarded.
  try {
    const res = await axios.get(url, {
      params: { postcode: zip, country: country.toLowerCase(), format: "json", apiKey: key() },
      timeout: 20_000,
    });
    await logUsage({ provider: "geoapify", endpoint: "geocode", httpStatus: res.status });
    const r = res.data?.results?.find((candidate: Record<string, unknown>) =>
      resultMatchesCountry(candidate, country) &&
      normalizeZip(String(candidate.postcode ?? ""), country) === normalizeZip(zip, country)
    ) as Record<string, unknown> | undefined;
    if (!r) return null;
    const bbox = resultBbox(r);
    if (bbox) return bbox;
    if (r.lat != null && r.lon != null) {
      // No bbox returned: synthesize a ~5km box around the centroid.
      const d = 0.05;
      const lat = Number(r.lat);
      const lon = Number(r.lon);
      return [lat - d, lon - d, lat + d, lon + d];
    }
    return null;
  } catch (err) {
    const status = axios.isAxiosError(err) ? err.response?.status ?? 0 : 0;
    await logUsage({ provider: "geoapify", endpoint: "geocode", httpStatus: status });
    throw err;
  }
}

/**
 * City/state name → bounding box, via Geoapify's geocoder. Exists so
 * city-based discovery tasks (the daily niche cron, sweeps, stress tests —
 * the entire automated pipeline) can also reach Geoapify Places, which
 * otherwise only fires for zip/bbox/center tasks and never runs in practice.
 * Callers should NOT feed this bbox back into Overpass: Overpass resolves the
 * same city by administrative-boundary name, which is more precise than a
 * rectangle and avoids homonym-city collisions.
 */
export async function geocodeCity(
  city: string,
  state: string | undefined,
  country: SupportedCountry = "US",
): Promise<[number, number, number, number] | null> {
  const url = `${BASE}/v1/geocode/search`;
  try {
    const res = await axios.get(url, {
      params: {
        text: [city, state, country].filter(Boolean).join(", "),
        type: "city",
        format: "json",
        apiKey: key(),
      },
      timeout: 20_000,
    });
    await logUsage({ provider: "geoapify", endpoint: "geocode_city", httpStatus: res.status });
    const r = res.data?.results?.find((candidate: Record<string, unknown>) =>
      resultMatchesCountry(candidate, country) &&
      sameToken(city, candidate.city, candidate.name) &&
      sameToken(state, candidate.state_code, candidate.state)
    ) as Record<string, unknown> | undefined;
    if (!r) return null;
    const bbox = resultBbox(r);
    if (bbox) return bbox;
    if (r.lat != null && r.lon != null) {
      // No bbox returned: synthesize a box around the centroid. A city
      // covers more ground than a zip, so use a wider default than geocodeZip.
      const d = 0.15;
      const lat = Number(r.lat);
      const lon = Number(r.lon);
      return [lat - d, lon - d, lat + d, lon + d];
    }
    return null;
  } catch (err) {
    const status = axios.isAxiosError(err) ? err.response?.status ?? 0 : 0;
    await logUsage({ provider: "geoapify", endpoint: "geocode_city", httpStatus: status });
    return null; // best-effort: Geoapify staying unreachable for this task is not fatal
  }
}

interface GeoapifyFeature {
  properties: Record<string, unknown>;
}

function kilometersBetween(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function featureInsideScope(
  properties: Record<string, unknown>,
  scope: Pick<DiscoveryParams, "bbox" | "center" | "radiusKm" | "city" | "state" | "zip">,
  country: SupportedCountry,
): boolean {
  if (!resultMatchesCountry(properties, country)) return false;
  if (!sameToken(scope.city, properties.city)) return false;
  if (!sameToken(scope.state, properties.state_code, properties.state)) return false;
  if (
    scope.zip &&
    normalizeZip(String(properties.postcode ?? ""), country) !== normalizeZip(scope.zip, country)
  ) return false;

  const lat = Number(properties.lat);
  const lon = Number(properties.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
  if (scope.bbox) {
    const [lat1, lon1, lat2, lon2] = scope.bbox;
    if (
      lat < Math.min(lat1, lat2) || lat > Math.max(lat1, lat2) ||
      lon < Math.min(lon1, lon2) || lon > Math.max(lon1, lon2)
    ) return false;
  }
  if (scope.center && scope.radiusKm != null) {
    if (kilometersBetween(scope.center.lat, scope.center.lon, lat, lon) > scope.radiusKm) return false;
  }
  return true;
}

/** Pure: map a Geoapify Places feature collection to NormalizedLeads. */
export function parseGeoapify(
  features: GeoapifyFeature[],
  industrySlug: string,
  country: SupportedCountry = "US",
  scope?: Pick<DiscoveryParams, "bbox" | "center" | "radiusKm" | "city" | "state" | "zip">,
): NormalizedLead[] {
  const industry = getIndustry(industrySlug);
  const now = new Date().toISOString();
  const out: NormalizedLead[] = [];
  for (const f of features ?? []) {
    const p = f.properties;
    const name = String(p.name ?? "");
    if (!name) continue;
    if (scope && !featureInsideScope(p, scope, country)) continue;
    // Geoapify's `service` category contains every kind of service business.
    // It is only a candidate pool for trades, never proof of the requested
    // vertical; validate the provider's category text and business name.
    if (
      GENERIC_SERVICE_INDUSTRIES.has(industrySlug) &&
      !industryMatchesText(
        industrySlug,
        name,
        typeof p.categories === "string" ? p.categories : JSON.stringify(p.categories ?? ""),
      )
    ) continue;
    out.push({
      source: "geoapify",
      source_id: String(p.place_id ?? `${p.lat},${p.lon}`),
      business_name: name,
      category: industry?.name ?? "",
      industry: industrySlug,
      address: String(p.address_line1 ?? p.street ?? ""),
      city: String(p.city ?? ""),
      state: String(p.state_code ?? p.state ?? ""),
      zip: String(p.postcode ?? ""),
      country,
      phone: String(p.phone ?? ""),
      website: String(p.website ?? ""),
      email: "",
      latitude: p.lat != null ? String(p.lat) : "",
      longitude: p.lon != null ? String(p.lon) : "",
      raw_tags: p,
      captured_at: now,
    });
  }
  return out;
}

export const geoapifyProvider: DiscoveryProvider = {
  name: "geoapify",
  async discover(p: DiscoveryParams): Promise<NormalizedLead[]> {
    const categories = GEOAPIFY_CATEGORIES[p.industry];
    if (!categories) return []; // no category mapping — rely on Overpass
    if (!(await withinDailyBudget("geoapify", "BUDGET_GEOAPIFY_DAILY"))) return [];
    if (!p.center || !p.radiusKm) {
      // Geoapify circle filter needs a center; skip if only a bbox was given.
      if (!p.bbox) return [];
    }
    const filter = p.center && p.radiusKm
      ? `circle:${p.center.lon},${p.center.lat},${Math.round(p.radiusKm * 1000)}`
      : `rect:${p.bbox![1]},${p.bbox![0]},${p.bbox![3]},${p.bbox![2]}`;
    const url = `${BASE}/v2/places`;
    try {
      const res = await axios.get(url, {
        params: { categories, filter, limit: 100, apiKey: key() },
        timeout: 30_000,
      });
      await logUsage({ provider: "geoapify", endpoint: "places", httpStatus: res.status });
      return parseGeoapify(res.data?.features ?? [], p.industry, p.country ?? "US", p);
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status ?? 0 : 0;
      await logUsage({ provider: "geoapify", endpoint: "places", httpStatus: status });
      throw err;
    }
  },
};
