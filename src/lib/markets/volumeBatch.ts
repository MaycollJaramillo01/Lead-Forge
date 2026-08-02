/**
 * Configuración de captura en volumen, compartida por el cron diario
 * (src/lib/inngest/functions/runVolumeBatch.ts) y el script manual
 * (scripts/run-volume-batch.ts) para que ambos disparen exactamente las
 * mismas combinaciones.
 *
 * Medido en vivo el 2026-08-02: 80 tareas → 6.767 leads en 23 minutos.
 * El volumen sale del tamaño de ciudad × densidad del rubro, no de la
 * concurrencia: "restaurants @ Houston" rindió 903 leads en una sola tarea,
 * mientras una ciudad chica entera rinde decenas.
 */

export interface VolumeCombo {
  city: string;
  state: string;
  industry: string;
}

/**
 * Ciudades grandes con presencia latina alta (superset de
 * LATINO_CONSTRUCTION_MARKETS, mismo criterio ACS B03003), ordenadas por
 * tamaño. Son más que las del nicho diario a propósito: la rotación
 * necesita margen para que la ventana de dedupe de 30 días no deje sin
 * material a las corridas siguientes.
 */
export const VOLUME_MARKETS: ReadonlyArray<{ city: string; state: string }> = [
  { city: "Houston", state: "TX" },
  { city: "Los Angeles", state: "CA" },
  { city: "San Antonio", state: "TX" },
  { city: "Dallas", state: "TX" },
  { city: "Phoenix", state: "AZ" },
  { city: "Chicago", state: "IL" },
  { city: "Miami", state: "FL" },
  { city: "El Paso", state: "TX" },
  { city: "Las Vegas", state: "NV" },
  { city: "Albuquerque", state: "NM" },
  { city: "Fresno", state: "CA" },
  { city: "Austin", state: "TX" },
  { city: "Fort Worth", state: "TX" },
  { city: "Tucson", state: "AZ" },
  { city: "Sacramento", state: "CA" },
  { city: "San Diego", state: "CA" },
  { city: "Orlando", state: "FL" },
  { city: "Tampa", state: "FL" },
  { city: "Denver", state: "CO" },
  { city: "San Jose", state: "CA" },
];

/** Rubros más densos primero: son los que cargan el volumen. */
export const VOLUME_INDUSTRIES: ReadonlyArray<string> = [
  "restaurants",
  "beauty",
  "auto_repair",
  "bakeries",
  "clothing_boutiques",
  "dental",
  "furniture",
  "jewelry",
  "used_car_sales",
  "florists",
  "cleaning",
  "contractors",
  "landscaping",
  "plumbing",
  "roofing",
  "tire_shops",
];

/** Número de día UTC, para rotar la ventana entre corridas diarias. */
export function volumeDayNumber(at = new Date()): number {
  return Math.floor(
    Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()) / 86_400_000,
  );
}

/**
 * Ciudades × industrias para una corrida. `offset` desplaza la ventana (por
 * defecto el número de día) para que dos días seguidos no repitan las mismas
 * combinaciones — repetirlas dentro de SCRAPE_DEDUP_DAYS rinde ~0 por diseño.
 */
export function buildVolumeCombos(options: {
  cities?: number;
  industries?: number;
  offset?: number;
} = {}): VolumeCombo[] {
  const cityCount = Math.max(1, Math.min(options.cities ?? 10, VOLUME_MARKETS.length));
  const industryCount = Math.max(1, Math.min(options.industries ?? 8, VOLUME_INDUSTRIES.length));
  const offset = Math.max(0, Math.trunc(options.offset ?? volumeDayNumber()));

  const combos: VolumeCombo[] = [];
  for (let c = 0; c < cityCount; c += 1) {
    const market = VOLUME_MARKETS[(offset + c) % VOLUME_MARKETS.length];
    for (let i = 0; i < industryCount; i += 1) {
      const industry = VOLUME_INDUSTRIES[(offset + i) % VOLUME_INDUSTRIES.length];
      combos.push({ city: market.city, state: market.state, industry });
    }
  }
  return combos;
}
