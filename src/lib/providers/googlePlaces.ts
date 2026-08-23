import { getIndustry } from "@/lib/industry/map";
import {
  logUsage,
  requestHash,
  withinMonthlyBudget,
} from "@/lib/usage/log";
import type { DiscoveryParams, DiscoveryProvider, NormalizedLead, SupportedCountry } from "./types";

const ENDPOINT = "https://places.googleapis.com/v1/places:searchText";
const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.addressComponents",
  "places.primaryTypeDisplayName",
  "places.businessStatus",
  "places.nationalPhoneNumber",
  "places.websiteUri",
  "places.location",
  "places.googleMapsUri",
].join(",");

const SPANISH_INDUSTRY: Record<string, string> = {
  roofing: "techadores",
  hvac: "aire acondicionado y calefaccion",
  plumbing: "plomeros",
  painting: "pintores de casas",
  // Medido 2026-08-23 en Los Angeles: "contratistas de framing" devuelve 13
  // resultados y "carpinteria de obra y estructuras de madera" devuelve 1.
  // El termino del oficio se usa en ingles aun hablando espanol.
  framing: "contratistas de framing",
  landscaping: "jardineria y paisajismo",
  cleaning: "limpieza de casas",
  flooring: "instalacion de pisos",
  remodeling: "remodelacion de casas",
  restaurants: "restaurantes latinos",
  beauty: "salones de belleza latinos",
  dental: "dentistas que hablan espanol",
  auto_repair: "mecanicos latinos",
  junk_car_removal: "retiro de carros chatarra",
  contractors: "contratistas generales",
};

interface GoogleTextSearchResponse {
  places?: GooglePlace[];
}

interface GooglePlace {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  addressComponents?: Array<{
    longText?: string;
    shortText?: string;
    types?: string[];
  }>;
  primaryTypeDisplayName?: { text?: string };
  businessStatus?: string;
  nationalPhoneNumber?: string;
  websiteUri?: string;
  location?: { latitude?: number; longitude?: number };
  googleMapsUri?: string;
}

export const googlePlacesEnabled = (): boolean =>
  Boolean(process.env.GOOGLE_PLACES_API_KEY?.trim());

function locationText(p: DiscoveryParams): string {
  return [p.city, p.state, p.zip].filter(Boolean).join(", ") || (p.country === "GB" ? "United Kingdom" : "United States");
}

export function buildUkQueries(p: DiscoveryParams): string[] {
  const location = locationText(p);
  const industry = getIndustry(p.industry)?.name ?? p.industry.replaceAll("_", " ");
  return [
    `${industry} in ${location}`,
    `${industry} near ${location}`,
    `best local ${industry} ${location}`,
  ];
}

/**
 * Query expansion intentionally searches in Spanish and English. Results are
 * candidates matching those terms, not proof of a business owner's ethnicity.
 */
export function buildLatinoQueries(p: DiscoveryParams): string[] {
  const location = locationText(p);
  const industry = getIndustry(p.industry)?.name ?? p.industry.replaceAll("_", " ");
  const spanish = SPANISH_INDUSTRY[p.industry] ?? industry;
  return [
    `${spanish} en ${location}`,
    `${industry} latino en ${location}`,
    `${industry} hispanic owned in ${location}`,
  ];
}

function addressPart(
  place: GooglePlace,
  type: string,
  short = false,
): string {
  const component = place.addressComponents?.find((item) =>
    item.types?.includes(type),
  );
  return (short ? component?.shortText : component?.longText) ?? "";
}

export function parseGooglePlace(
  place: GooglePlace,
  industry: string,
  matchedQuery: string,
  country: SupportedCountry = "US",
): NormalizedLead | null {
  const id = place.id?.trim();
  const name = place.displayName?.text?.trim();
  if (!id || !name) return null;
  if (
    place.businessStatus &&
    place.businessStatus !== "OPERATIONAL"
  ) return null;

  const city =
    addressPart(place, "locality") ||
    addressPart(place, "postal_town") ||
    addressPart(place, "sublocality_level_1");

  return {
    source: "google_places",
    source_id: id,
    business_name: name,
    category: place.primaryTypeDisplayName?.text ?? industry,
    industry,
    address: place.formattedAddress ?? "",
    city,
    state: addressPart(place, "administrative_area_level_1", true),
    zip: addressPart(place, "postal_code"),
    country,
    phone: place.nationalPhoneNumber ?? "",
    website: place.websiteUri ?? "",
    email: "",
    latitude: place.location?.latitude?.toString() ?? "",
    longitude: place.location?.longitude?.toString() ?? "",
    raw_tags: {
      businessStatus: place.businessStatus ?? "UNKNOWN",
      googleMapsUri: place.googleMapsUri ?? "",
      matchedQuery,
    },
    captured_at: new Date().toISOString(),
  };
}

async function searchText(
  query: string,
  p: DiscoveryParams,
): Promise<NormalizedLead[]> {
  const key = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (!key) return [];

  const allowed = await withinMonthlyBudget(
    "google_places",
    "BUDGET_GOOGLE_PLACES_MONTHLY",
  );
  if (!allowed) {
    throw new Error("Google Places monthly safety limit reached");
  }

  const body = {
    textQuery: query,
    languageCode: p.country === "GB" ? "en" : "es",
    regionCode: p.country ?? "US",
    maxResultCount: 20,
  };
  const hash = requestHash(body);
  let status = 0;

  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": FIELD_MASK,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    status = response.status;
    if (!response.ok) {
      const payload = await response.json().catch(() => null) as {
        error?: { message?: string };
      } | null;
      throw new Error(
        payload?.error?.message ?? `Google Places request failed (${status})`,
      );
    }

    const data = await response.json() as GoogleTextSearchResponse;
    return (data.places ?? [])
      .map((place) => parseGooglePlace(place, p.industry, query, p.country ?? "US"))
      .filter((lead): lead is NormalizedLead => lead !== null);
  } finally {
    await logUsage({
      provider: "google_places",
      endpoint: "places:searchText",
      httpStatus: status || undefined,
      creditsUsed: 1,
      requestHash: hash,
    });
  }
}

/**
 * Live-only Places lookup. Callers must not persist or export the returned
 * Google Maps content. Place IDs may be stored separately under Google's terms.
 */
/**
 * `maxQueries` acota cuántas consultas se gastan en esta búsqueda. Existe
 * porque el cupo gratuito son 1.000 llamadas/mes: usada como refuerzo de los
 * rubros que OSM no cubre, una sola consulta por tarea rinde el triple de
 * tareas cubiertas que las tres consultas bilingües del modo exploración.
 */
export async function discoverPlaces(
  p: DiscoveryParams,
  maxQueries?: number,
): Promise<NormalizedLead[]> {
    if (!googlePlacesEnabled()) return [];

    const requested = maxQueries ?? Number(process.env.GOOGLE_PLACES_MAX_QUERIES ?? "3");
    const queryLimit = Number.isFinite(requested)
      ? Math.min(3, Math.max(1, Math.floor(requested)))
      : 3;
    const seen = new Map<string, NormalizedLead>();

    const queries = p.country === "GB" ? buildUkQueries(p) : buildLatinoQueries(p);
    for (const query of queries.slice(0, queryLimit)) {
      const results = await searchText(query, p);
      for (const lead of results) {
        if (!seen.has(lead.source_id)) seen.set(lead.source_id, lead);
      }
    }

    return [...seen.values()].sort((a, b) => {
      const aOpportunity = Number(!a.website) + Number(Boolean(a.phone));
      const bOpportunity = Number(!b.website) + Number(Boolean(b.phone));
      return bOpportunity - aOpportunity || a.business_name.localeCompare(b.business_name);
    });
}

export const googlePlacesProvider: DiscoveryProvider = {
  name: "google_places",
  discover: (p: DiscoveryParams) => discoverPlaces(p),
};
