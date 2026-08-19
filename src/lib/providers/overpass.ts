import axios from "axios";
import { getIndustry, type OsmTagFilter } from "@/lib/industry/map";
import { normalizeName } from "@/lib/normalize";
import { logUsage, requestHash } from "@/lib/usage/log";
import type {
  DiscoveryParams,
  DiscoveryProvider,
  NormalizedLead,
  SupportedCountry,
} from "./types";

const DEFAULT_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
] as const;

let endpointRotation = 0;

/**
 * Round-robin over the available instances so concurrent tasks spread across
 * servers instead of all queueing on the first one — each public instance
 * rate-limits per client, so N servers ≈ N× the safe total concurrency.
 * A configured OVERPASS_ENDPOINT (e.g. a self-hosted instance) joins the
 * rotation; postWithFallback still walks the whole list on failure.
 */
function endpoints(): string[] {
  const list = [...new Set([process.env.OVERPASS_ENDPOINT, ...DEFAULT_ENDPOINTS].filter(Boolean))] as string[];
  const start = endpointRotation++ % list.length;
  return [...list.slice(start), ...list.slice(0, start)];
}

interface OverpassElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

interface OverpassResponse {
  elements: OverpassElement[];
}

interface AreaSpec {
  /** clause appended to each statement, e.g. "(around:5000,32.7,-96.8)" */
  clause: string;
  /** optional preamble defining a named area set referenced by the clause */
  preamble: string;
}

/**
 * Resolve an area for the query in priority order:
 *   1. center + radiusKm  -> around:
 *   2. bbox               -> (minLat,minLon,maxLat,maxLon)
 *   3. city (+ state)     -> Overpass `area` set (zero external geocoding)
 */
/**
 * Nombre corriente de ciudad -> nombre real del límite administrativo en OSM,
 * por país. Solo entradas verificadas contra Overpass.
 */
const OSM_CITY_ALIASES: Record<string, string> = {
  // Verificado 2026-08-18 contra Nominatim; entre paréntesis la relación OSM.
  // Cada una de estas ciudades devolvía CERO en silencio: el área no existe
  // con su nombre corriente, así que la consulta corría sobre un área vacía.
  "GB:london": "Greater London",
  "GB:edinburgh": "City of Edinburgh", // relation/1920901
  "GB:glasgow": "Glasgow City", // relation/1906767
  "GB:nottingham": "City of Nottingham", // relation/123292
  "GB:leicester": "City of Leicester", // relation/162353
  "GB:belfast": "Belfast City District", // relation/19414244
  "ES:valencia": "València", // relation/344953
  "ES:alicante": "Alacant / Alicante", // relation/342792
};

function resolveArea(p: DiscoveryParams): AreaSpec {
  if (p.center && p.radiusKm) {
    const meters = Math.round(p.radiusKm * 1000);
    return { clause: `(around:${meters},${p.center.lat},${p.center.lon})`, preamble: "" };
  }
  if (p.bbox) {
    const [minLat, minLon, maxLat, maxLon] = p.bbox;
    return { clause: `(${minLat},${minLon},${maxLat},${maxLon})`, preamble: "" };
  }
  if (p.city) {
    // Disambiguate by state via admin boundaries when provided.
    const country = p.country ?? "US";
    // Algunas ciudades no existen en OSM con su nombre corriente: el límite
    // administrativo de Londres se llama "Greater London" y no hay ninguna
    // relación "London", así que la consulta anterior devolvía área vacía y
    // 0 leads en el mercado más grande del Reino Unido (verificado contra
    // Overpass: 0 relaciones "London" vs 6.040 restaurantes en el área
    // "Greater London").
    const alias = OSM_CITY_ALIASES[`${country}:${p.city.trim().toLowerCase()}`];
    const city = alias ?? p.city;
    // Si la ciudad resuelta ES la región, anidarla dentro de sí misma da
    // vacío; en ese caso se busca directamente sobre el área.
    const rawState = p.state?.trim();
    // Con alias no se anida por región. Varias de estas áreas son autoridades
    // unitarias que NO están dentro del condado del que llevan el nombre
    // ("City of Leicester" no cae dentro de "Leicestershire"), así que anidar
    // devolvía vacío igual que antes. El nombre con alias ya es inequívoco y
    // el área de país sigue acotando la consulta.
    const stateCode = alias || (rawState && rawState.toLowerCase() === city.toLowerCase())
      ? undefined
      : rawState;
    // A same-named city exists in other countries (Santa Ana/El Salvador,
    // Brownsville/PA vs TX). Constrain every result element to the country area
    // as well, which is a reliable node-in-area filter, so homonyms drop out.
    const countryArea = `area["ISO3166-1"="${country}"]["admin_level"="2"]->.country;\n`;
    // US y CA etiquetan estado/provincia con ISO3166-2 en admin_level 4; GB no
    // sigue ese esquema y se resuelve por nombre.
    const stateFilter = stateCode
      ? country === "US" || country === "CA"
        ? `area["ISO3166-2"="${country}-${stateCode.toUpperCase()}"]["admin_level"="4"]->.st;\n`
        : `area["name"="${stateCode}"]["boundary"="administrative"]->.st;\n`
      : "";
    const cityArea = stateCode
      ? `area["name"="${city}"]["boundary"="administrative"](area.st)->.searchArea;`
      : `area["name"="${city}"]["boundary"="administrative"]->.searchArea;`;
    return {
      clause: "(area.searchArea)(area.country)",
      preamble: `${countryArea}${stateFilter}${cityArea}\n`,
    };
  }
  throw new Error("overpass: need center+radiusKm, bbox, or city");
}

function tagSelector(f: OsmTagFilter): string {
  if (!f.v || f.v === "*") return `["${f.k}"]`;
  return `["${f.k}"="${f.v}"]`;
}

/** True when an element's tags satisfy a single filter (value "*"/undefined = any). */
function tagMatches(tags: Record<string, string>, f: OsmTagFilter): boolean {
  const value = tags[f.k];
  if (value == null) return false;
  return !f.v || f.v === "*" || value === f.v;
}

/** Pure: build Overpass QL for an industry over an area. Unit-tested. */
export function buildOverpassQL(
  industrySlug: string,
  p: DiscoveryParams,
): string {
  const industry = getIndustry(industrySlug);
  if (!industry) throw new Error(`unknown industry: ${industrySlug}`);
  const area = resolveArea(p);
  const stmts: string[] = [];
  // Broad tags are queried too, then name-filtered at parse time.
  for (const f of [...industry.osm, ...(industry.broadOsm ?? [])]) {
    const sel = tagSelector(f);
    stmts.push(`  node${sel}${area.clause};`);
    stmts.push(`  way${sel}${area.clause};`);
    stmts.push(`  relation${sel}${area.clause};`);
  }
  return `[out:json][timeout:60];\n${area.preamble}(\n${stmts.join("\n")}\n);\nout center tags;`;
}

/** Pure: map an Overpass response to NormalizedLeads. Unit-tested. */
export function parseOverpassResponse(
  json: OverpassResponse,
  industrySlug: string,
  country: SupportedCountry = "US",
): NormalizedLead[] {
  const industry = getIndustry(industrySlug);
  const broad = industry?.broadOsm ?? [];
  // normalizeName (no toLowerCase a secas) porque pliega acentos: con la
  // comparación cruda "Pensión Ana" no contiene "pension" y todo el
  // alojamiento español con tilde se caía del nicho.
  const hints = (industry?.nameHints ?? []).map(normalizeName).filter(Boolean);
  const now = new Date().toISOString();
  const out: NormalizedLead[] = [];
  for (const el of json.elements ?? []) {
    const tags = el.tags ?? {};
    const name = tags.name ?? tags["operator"] ?? "";
    if (!name) continue; // unnamed geometry is not a sellable lead
    // A result that qualifies ONLY through a broad tag (e.g. office=company)
    // must look like the category by name, or it's a corporate office, not a lead.
    if (broad.length) {
      const isSpecific = (industry?.osm ?? []).some((f) => tagMatches(tags, f));
      if (!isSpecific && broad.some((f) => tagMatches(tags, f))) {
        const folded = normalizeName(name);
        if (!hints.some((h) => folded.includes(h))) continue;
      }
    }
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    out.push({
      source: "openstreetmap",
      source_id: `${el.type}/${el.id}`,
      business_name: name,
      category: industry?.name ?? "",
      industry: industrySlug,
      address: [tags["addr:housenumber"], tags["addr:street"]]
        .filter(Boolean)
        .join(" "),
      city: tags["addr:city"] ?? "",
      state: tags["addr:state"] ?? "",
      zip: tags["addr:postcode"] ?? "",
      country,
      phone: tags.phone ?? tags["contact:phone"] ?? "",
      website: tags.website ?? tags["contact:website"] ?? "",
      email: tags.email ?? tags["contact:email"] ?? "",
      latitude: lat != null ? String(lat) : "",
      longitude: lon != null ? String(lon) : "",
      raw_tags: tags,
      captured_at: now,
    });
  }
  return out;
}

async function postWithFallback(ql: string): Promise<OverpassResponse> {
  let lastStatus = 0;
  let lastError: unknown;

  // Public Overpass instances can rate-limit or reject an otherwise valid
  // query. Move to the next instance instead of reporting a false zero.
  for (const endpoint of endpoints()) {
    try {
      const res = await axios.post<OverpassResponse>(
        endpoint,
        new URLSearchParams({ data: ql }).toString(),
        {
          headers: {
            "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
            Accept: "application/json",
            "User-Agent": "LeadForge/1.0 business-discovery",
          },
          timeout: 90_000,
        },
      );
      return res.data;
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status ?? 0 : 0;
      lastStatus = status;
      lastError = err;
      await logUsage({ provider: "openstreetmap", endpoint: "interpreter", httpStatus: status });
    }
  }

  await logUsage({ provider: "openstreetmap", endpoint: "interpreter", httpStatus: lastStatus });
  const detail = axios.isAxiosError(lastError) && lastError.message
    ? `: ${lastError.message}`
    : "";
  throw new Error(`Overpass no está disponible (HTTP ${lastStatus || "sin respuesta"})${detail}`);
}

/**
 * Consulta mínima que verifica si el límite administrativo de la ciudad
 * existe. Se usa solo cuando una búsqueda por ciudad devuelve cero: cero con
 * área válida es un resultado legítimo (dedupe, zona sin negocios); cero con
 * área inexistente es un error de configuración que debe sonar fuerte. Sin
 * esta distinción, Londres capturó cero en silencio durante meses porque su
 * límite en OSM se llama "Greater London".
 */
export function buildAreaProbeQL(p: DiscoveryParams): string | null {
  if (!p.city || p.bbox || (p.center && p.radiusKm)) return null;
  const { preamble } = resolveArea(p);
  return `[out:json][timeout:25];\n${preamble}.searchArea out count;`;
}

/** Cuenta de áreas del probe; el shape de out count es un elemento type:"count". */
export function probeFoundArea(json: OverpassResponse): boolean {
  const count = (json.elements ?? []).find(
    (el) => (el as { type?: string }).type === "count",
  ) as { tags?: { areas?: string; total?: string } } | undefined;
  return Number(count?.tags?.areas ?? count?.tags?.total ?? 0) > 0;
}

export const overpassProvider: DiscoveryProvider = {
  name: "openstreetmap",
  async discover(p: DiscoveryParams): Promise<NormalizedLead[]> {
    const ql = buildOverpassQL(p.industry, p);
    const json = await postWithFallback(ql);
    await logUsage({
      provider: "openstreetmap",
      endpoint: "interpreter",
      httpStatus: 200,
      requestHash: requestHash({ ql }),
    });
    const leads = parseOverpassResponse(json, p.industry, p.country ?? "US");

    if (!leads.length) {
      const probe = buildAreaProbeQL(p);
      if (probe) {
        const probeJson = await postWithFallback(probe);
        if (!probeFoundArea(probeJson)) {
          throw new Error(
            `Overpass no encontró el límite administrativo "${p.city}"` +
            `${p.state ? ` (${p.state})` : ""} en ${p.country ?? "US"}. ` +
            "Verificá el nombre real del área en OSM o agregalo a OSM_CITY_ALIASES.",
          );
        }
      }
    }
    return leads;
  },
};
