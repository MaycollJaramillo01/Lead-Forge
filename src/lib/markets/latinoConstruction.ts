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

const SURNAME_SIGNALS = [
  "aguilar", "alvarez", "castillo", "chavez", "cruz", "diaz", "flores",
  "garcia", "gomez", "gonzalez", "gutierrez", "hernandez", "jimenez",
  "lopez", "martinez", "mendoza", "morales", "ortiz", "perez", "ramirez",
  "ramos", "reyes", "rivera", "rodriguez", "romero", "ruiz", "sanchez",
  "silva", "torres", "vargas", "vasquez",
] as const;

function normalizeTokens(value: string): string[] {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);
}

/** Returns the matched surname token as a weak targeting signal, never proof. */
export function findLatinoSurnameSignal(businessName: string): string | null {
  const tokens = new Set(normalizeTokens(businessName));
  return SURNAME_SIGNALS.find((surname) => tokens.has(surname)) ?? null;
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
