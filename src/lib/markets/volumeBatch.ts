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

import { DAILY_MARKETS, type DailyNicheCountry } from "@/lib/markets/dailyNiche";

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
  // Ampliación 2026-08-18. Con 20 ciudades × 16 rubros eran 320 combinaciones
  // únicas contra 2.400 turnos por ventana de dedupe (80/día × 30 días): cada
  // combinación se repetía ~7,5 veces y a partir de la primera pasada rendía
  // ~0 por diseño. Ese era el techo real de la meta de 2.000/día, no las
  // fuentes. Con 85 ciudades son 1.360 combinaciones y la rotación tarda 8,5
  // días en dar la vuelta en vez de 2.
  // Las 65 verificadas una por una contra Nominatim: todas existen como
  // límite administrativo con ese nombre exacto (0 descartes).
  { city: "New York", state: "NY" },
  { city: "Philadelphia", state: "PA" },
  { city: "Long Beach", state: "CA" },
  { city: "Anaheim", state: "CA" },
  { city: "Santa Ana", state: "CA" },
  { city: "Riverside", state: "CA" },
  { city: "Stockton", state: "CA" },
  { city: "Bakersfield", state: "CA" },
  { city: "Chula Vista", state: "CA" },
  { city: "Oxnard", state: "CA" },
  { city: "Modesto", state: "CA" },
  { city: "San Bernardino", state: "CA" },
  { city: "Salinas", state: "CA" },
  { city: "Pomona", state: "CA" },
  { city: "Corpus Christi", state: "TX" },
  { city: "Laredo", state: "TX" },
  { city: "McAllen", state: "TX" },
  { city: "Brownsville", state: "TX" },
  { city: "Arlington", state: "TX" },
  { city: "Plano", state: "TX" },
  { city: "Garland", state: "TX" },
  { city: "Irving", state: "TX" },
  { city: "Lubbock", state: "TX" },
  { city: "Amarillo", state: "TX" },
  { city: "Pasadena", state: "TX" },
  { city: "Mesa", state: "AZ" },
  { city: "Chandler", state: "AZ" },
  { city: "Glendale", state: "AZ" },
  { city: "Yuma", state: "AZ" },
  { city: "Aurora", state: "CO" },
  { city: "Colorado Springs", state: "CO" },
  { city: "Hialeah", state: "FL" },
  { city: "Fort Lauderdale", state: "FL" },
  { city: "Kissimmee", state: "FL" },
  { city: "Hollywood", state: "FL" },
  { city: "Newark", state: "NJ" },
  { city: "Jersey City", state: "NJ" },
  { city: "Paterson", state: "NJ" },
  { city: "Elizabeth", state: "NJ" },
  { city: "Allentown", state: "PA" },
  { city: "Reading", state: "PA" },
  { city: "Atlanta", state: "GA" },
  { city: "Charlotte", state: "NC" },
  { city: "Raleigh", state: "NC" },
  { city: "Nashville", state: "TN" },
  { city: "Milwaukee", state: "WI" },
  { city: "Kansas City", state: "MO" },
  { city: "Oklahoma City", state: "OK" },
  { city: "Tulsa", state: "OK" },
  { city: "Salt Lake City", state: "UT" },
  { city: "Portland", state: "OR" },
  // Reno tiene además directorio de cámara cargado (chamberDirectory.ts).
  { city: "Reno", state: "NV" },
  { city: "Santa Fe", state: "NM" },
  { city: "Las Cruces", state: "NM" },
  { city: "Providence", state: "RI" },
  { city: "Bridgeport", state: "CT" },
  { city: "Hartford", state: "CT" },
  { city: "Springfield", state: "MA" },
  { city: "Worcester", state: "MA" },
  { city: "Cicero", state: "IL" },
  { city: "Aurora", state: "IL" },
  { city: "Joliet", state: "IL" },
  { city: "Waukegan", state: "IL" },
  { city: "Omaha", state: "NE" },
  { city: "Boise", state: "ID" },
  // Segundo tramo, misma verificación contra Nominatim (70 de 70 existen).
  // Con 155 ciudades × 16 rubros son 2.480 combinaciones únicas contra los
  // 2.400 turnos de la ventana: recién acá el barrido puede sostener 80
  // tareas productivas por día durante los 30 días sin repetir combinación.
  { city: "Fontana", state: "CA" },
  { city: "Moreno Valley", state: "CA" },
  { city: "Santa Clarita", state: "CA" },
  { city: "Oceanside", state: "CA" },
  { city: "Garden Grove", state: "CA" },
  { city: "Rancho Cucamonga", state: "CA" },
  { city: "Ontario", state: "CA" },
  { city: "Elk Grove", state: "CA" },
  { city: "Corona", state: "CA" },
  { city: "Lancaster", state: "CA" },
  { city: "Palmdale", state: "CA" },
  { city: "Hayward", state: "CA" },
  { city: "Escondido", state: "CA" },
  { city: "Sunnyvale", state: "CA" },
  { city: "Fremont", state: "CA" },
  { city: "Visalia", state: "CA" },
  { city: "El Monte", state: "CA" },
  { city: "Downey", state: "CA" },
  { city: "Inglewood", state: "CA" },
  { city: "West Covina", state: "CA" },
  { city: "Norwalk", state: "CA" },
  { city: "Burbank", state: "CA" },
  { city: "Vallejo", state: "CA" },
  { city: "Fairfield", state: "CA" },
  { city: "El Cajon", state: "CA" },
  { city: "Rialto", state: "CA" },
  { city: "Victorville", state: "CA" },
  { city: "Murrieta", state: "CA" },
  { city: "Grand Prairie", state: "TX" },
  { city: "Mesquite", state: "TX" },
  { city: "McKinney", state: "TX" },
  { city: "Frisco", state: "TX" },
  { city: "Killeen", state: "TX" },
  { city: "Waco", state: "TX" },
  { city: "Midland", state: "TX" },
  { city: "Odessa", state: "TX" },
  { city: "Abilene", state: "TX" },
  { city: "Beaumont", state: "TX" },
  { city: "Round Rock", state: "TX" },
  { city: "Denton", state: "TX" },
  { city: "Carrollton", state: "TX" },
  { city: "Edinburg", state: "TX" },
  { city: "Bryan", state: "TX" },
  { city: "Tyler", state: "TX" },
  { city: "San Angelo", state: "TX" },
  { city: "Scottsdale", state: "AZ" },
  { city: "Gilbert", state: "AZ" },
  { city: "Tempe", state: "AZ" },
  { city: "Peoria", state: "AZ" },
  { city: "Surprise", state: "AZ" },
  { city: "Henderson", state: "NV" },
  { city: "North Las Vegas", state: "NV" },
  { city: "Sparks", state: "NV" },
  { city: "Lakewood", state: "CO" },
  { city: "Thornton", state: "CO" },
  { city: "Westminster", state: "CO" },
  { city: "Pueblo", state: "CO" },
  { city: "Greeley", state: "CO" },
  { city: "Cape Coral", state: "FL" },
  { city: "Pembroke Pines", state: "FL" },
  { city: "Miramar", state: "FL" },
  { city: "Gainesville", state: "FL" },
  { city: "Palm Bay", state: "FL" },
  { city: "Lakeland", state: "FL" },
  { city: "Clearwater", state: "FL" },
  { city: "West Palm Beach", state: "FL" },
  { city: "Pompano Beach", state: "FL" },
  { city: "Davie", state: "FL" },
  // OSM las escribe completas, no abreviadas: "St." no existe como área.
  { city: "Saint Petersburg", state: "FL" },
  { city: "Port Saint Lucie", state: "FL" },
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
  /** Listas propias de la subcuenta; por defecto, el mercado latino de EE. UU. */
  markets?: ReadonlyArray<{ city: string; state: string }>;
  industryList?: ReadonlyArray<string>;
} = {}): VolumeCombo[] {
  const markets = options.markets?.length ? options.markets : VOLUME_MARKETS;
  const industries = options.industryList?.length ? options.industryList : VOLUME_INDUSTRIES;
  const cityCount = Math.max(1, Math.min(options.cities ?? 10, markets.length));
  const industryCount = Math.max(1, Math.min(options.industries ?? 8, industries.length));
  const offset = Math.max(0, Math.trunc(options.offset ?? volumeDayNumber()));

  const combos: VolumeCombo[] = [];
  for (let c = 0; c < cityCount; c += 1) {
    const market = markets[(offset + c) % markets.length];
    for (let i = 0; i < industryCount; i += 1) {
      const industry = industries[(offset + i) % industries.length];
      combos.push({ city: market.city, state: market.state, industry });
    }
  }
  return combos;
}

/**
 * Perfil de captura de una subcuenta. Cada subcuenta es un cliente distinto,
 * con su propio país y sus propios rubros: consolidar sus mercados sería
 * mezclar inventarios que deben quedar separados.
 */
export interface CaptureProfile {
  country: DailyNicheCountry;
  markets: ReadonlyArray<{ city: string; state: string }>;
  industries: ReadonlyArray<string>;
}

/** Rubros densos de hospitalidad, medidos en España: hotels 227 leads/tarea,
 *  hostales 112, campings 52. Son los que sostienen el volumen de MAO. */
const ES_INDUSTRIES = [
  "hotels", "hostales", "campings", "resorts",
  "restaurants", "beauty", "bakeries", "auto_repair",
  // Rubros densos de comercio de calle, sumados para que la capacidad de MAO
  // no dependa solo de la hospitalidad (8 rubros × 14 ciudades eran 112
  // combinaciones contra 2.400 turnos por ventana de dedupe).
  "dental", "clothing_boutiques", "florists", "jewelry",
  "furniture", "used_car_sales", "cleaning", "tire_shops",
] as const;

/**
 * Qué captura cada subcuenta en el cron diario, por slug.
 *
 * Antes, el barrido en volumen resolvía UNA sola subcuenta
 * (`getDefaultWorkspaceId()`), así que las 2.000 capturas diarias caían todas
 * en Cluster: medido el 2026-08-18, Cluster llevaba 20.461 leads en 7 días
 * contra 2 de FDS.UK y 0 de MAO AGENCY.
 *
 * El alta es explícita a propósito: una subcuenta nueva no hereda los mercados
 * de otro cliente sin que alguien lo decida. `enqueueVolumeBatch` informa las
 * que quedaron fuera en `skipped` para que la omisión no sea silenciosa.
 */
export const WORKSPACE_CAPTURE_PROFILES: Readonly<Record<string, CaptureProfile>> = {
  cluster: {
    country: "US",
    markets: VOLUME_MARKETS,
    industries: VOLUME_INDUSTRIES,
  },
  "fds-uk": {
    country: "GB",
    markets: DAILY_MARKETS.GB.map((m) => ({ city: m.city, state: m.state })),
    industries: VOLUME_INDUSTRIES,
  },
  "mao-agency": {
    country: "ES",
    markets: DAILY_MARKETS.ES.map((m) => ({ city: m.city, state: m.state })),
    industries: ES_INDUSTRIES,
  },
};
