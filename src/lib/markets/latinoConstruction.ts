export interface PriorityMarket {
  city: string;
  state: string;
  region: "West" | "Southwest" | "Texas" | "Florida" | "Midwest";
}

/**
 * Initial market set based on large-city population and Hispanic/Latino presence
 * in the U.S. Census Bureau 2024 ACS B03003 dataset. The list is operational,
 * not a claim about any individual business owner.
 */
export const LATINO_CONSTRUCTION_MARKETS: PriorityMarket[] = [
  { city: "Los Angeles", state: "CA", region: "West" },
  { city: "Houston", state: "TX", region: "Texas" },
  { city: "San Antonio", state: "TX", region: "Texas" },
  { city: "Phoenix", state: "AZ", region: "Southwest" },
  { city: "Dallas", state: "TX", region: "Texas" },
  { city: "El Paso", state: "TX", region: "Texas" },
  { city: "Miami", state: "FL", region: "Florida" },
  { city: "Las Vegas", state: "NV", region: "West" },
  { city: "Fresno", state: "CA", region: "West" },
  { city: "Riverside", state: "CA", region: "West" },
  { city: "Albuquerque", state: "NM", region: "Southwest" },
  { city: "Chicago", state: "IL", region: "Midwest" },
];

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const EXPLICIT_AUDIENCE_SIGNALS = [
  "latino",
  "latina",
  "hispanic",
  "hispano",
  "se habla espanol",
  "hablamos espanol",
] as const;

// Spans the full industry list (src/lib/industry/map.ts), not just
// construction: findLatinoAudienceSignal runs for every discovered lead now,
// so a plumber, a bakery and a quinceañera photographer all get checked.
const SPANISH_TRADE_SIGNALS = [
  // Construction / home trades
  "construccion", "contratista", "remodelacion", "techado", "plomeria", "pintura",
  "jardineria", "jardinero", "pisos",
  // Cleaning / auto
  "limpieza", "limpiadores", "taller mecanico", "mecanica", "mecanico", "llantera", "llantas",
  // Food & retail storefronts. Sin "boutique": es palabra francesa/inglesa de
  // uso corriente (y en Canadá, más todavía), no evidencia de español.
  "panaderia", "carniceria", "mercado latino", "abarrotes", "muebleria", "joyeria",
  // Personal care
  "salon de belleza", "peluqueria", "estetica", "barberia",
  // Community services
  "envios", "remesas", "notario", "impuestos", "guarderia", "cuidado de ninos",
  "floreria", "fotografia", "fotografo", "mudanza", "mudanzas",
  "autos usados", "carros usados", "lote de carros",
] as const;

const LATIN_CUISINE_SIGNALS = [
  "latin american", "mexican", "peruvian", "colombian", "venezuelan",
  "ecuadorian", "bolivian", "chilean", "argentinian", "cuban",
  "salvadoran", "guatemalan", "honduran", "nicaraguan", "panamanian",
  "puerto rican",
] as const;

/**
 * Finds public audience/language signals without inferring an owner's ethnicity
 * from their name. The result describes the marketing evidence, not identity.
 */
export function findLatinoAudienceSignal(
  businessName: string,
  rawTags: Record<string, unknown> = {},
): string | null {
  const publicText = normalizeText([
    businessName,
    rawTags["name:es"],
    rawTags.description,
    rawTags["description:es"],
  ].filter(Boolean).join(" "));

  const explicit = EXPLICIT_AUDIENCE_SIGNALS.find((signal) => publicText.includes(signal));
  if (explicit) return `señal pública: ${explicit}`;
  const cuisine = normalizeText(String(rawTags.cuisine ?? "")).replace(/_/g, " ");
  const latinCuisine = LATIN_CUISINE_SIGNALS.find((signal) => cuisine.includes(signal));
  if (latinCuisine) return `oferta pública latinoamericana: ${latinCuisine}`;
  // El código de idioma se busca SOLO en la etiqueta `language`, nunca en el
  // nombre del negocio: "spa" es el código ISO 639-2 del español, pero
  // tambien una palabra inglesa comun. Aplicarlo al nombre marcaba como
  // hispanohablante a cada "Health Spa" (medido sobre datos reales de
  // Toronto: 230 de 317 detecciones eran spas sin relación con el idioma).
  const languageTag = normalizeText(String(rawTags.language ?? ""));
  if (rawTags["name:es"] || rawTags["description:es"] || /\b(?:es|spa|spanish|espanol)\b/.test(languageTag)) {
    return "contenido público en español";
  }
  // Palabra completa (con plural opcional), no subcadena: "barberia" dentro de
  // "Barberian's Steak House" no es evidencia de nada.
  const trade = SPANISH_TRADE_SIGNALS.find((signal) =>
    new RegExp(`\\b${signal}s?\\b`).test(publicText),
  );
  return trade ? `nombre comercial en español: ${trade}` : null;
}

/** Rotate four cities per run so every market is covered in a nine-day cycle. */
export function marketsForSweep(at = new Date()): PriorityMarket[] {
  const interval = Math.floor(at.getTime() / (3 * 24 * 60 * 60 * 1000));
  const batchSize = 4;
  const start = (interval * batchSize) % LATINO_CONSTRUCTION_MARKETS.length;
  return Array.from({ length: batchSize }, (_, index) =>
    LATINO_CONSTRUCTION_MARKETS[(start + index) % LATINO_CONSTRUCTION_MARKETS.length],
  );
}
