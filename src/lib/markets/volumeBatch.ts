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
