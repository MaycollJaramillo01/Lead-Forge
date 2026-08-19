import { INDUSTRIES } from "@/lib/industry/map";

export type DailyNicheCountry = "US" | "GB" | "CA" | "ES";

export interface DailyNicheMarket {
  city: string;
  state: string;
  region: string;
}

/**
 * Mercados por país. Exportado porque los perfiles de captura por subcuenta
 * (src/lib/markets/volumeBatch.ts) reusan estas mismas listas: una sola fuente
 * de verdad de "qué ciudades se barren en cada país".
 */
export const DAILY_MARKETS: Record<DailyNicheCountry, DailyNicheMarket[]> = {
  US: [
    { city: "Los Angeles", state: "CA", region: "West" },
    { city: "Houston", state: "TX", region: "Texas" },
    { city: "Miami", state: "FL", region: "Florida" },
    { city: "Chicago", state: "IL", region: "Midwest" },
    { city: "Phoenix", state: "AZ", region: "Southwest" },
    { city: "San Antonio", state: "TX", region: "Texas" },
    { city: "Dallas", state: "TX", region: "Texas" },
    { city: "San Diego", state: "CA", region: "West" },
    { city: "San Jose", state: "CA", region: "West" },
    { city: "Austin", state: "TX", region: "Texas" },
    { city: "Jacksonville", state: "FL", region: "Florida" },
    { city: "Fort Worth", state: "TX", region: "Texas" },
    { city: "Columbus", state: "OH", region: "Midwest" },
    { city: "Charlotte", state: "NC", region: "Southeast" },
    { city: "Indianapolis", state: "IN", region: "Midwest" },
    { city: "Seattle", state: "WA", region: "West" },
    { city: "Denver", state: "CO", region: "West" },
    { city: "Boston", state: "MA", region: "Northeast" },
    { city: "Nashville", state: "TN", region: "Southeast" },
    { city: "Detroit", state: "MI", region: "Midwest" },
  ],
  /**
   * Mercados canadienses ordenados por presencia latinoamericana (censo 2021
   * de Statistics Canada): Montreal encabeza con 4,0% de su población, por
   * encima de Toronto (3,1%), y entre ambas concentran casi la mitad de los
   * 726.820 latinoamericanos del país. Igual que con la lista de EE. UU., es
   * un criterio para priorizar mercados, no una atribución sobre personas.
   */
  CA: [
    { city: "Montréal", state: "QC", region: "Quebec" },
    { city: "Toronto", state: "ON", region: "Ontario" },
    { city: "Vancouver", state: "BC", region: "British Columbia" },
    { city: "Calgary", state: "AB", region: "Alberta" },
    { city: "Edmonton", state: "AB", region: "Alberta" },
    { city: "Ottawa", state: "ON", region: "Ontario" },
    { city: "Mississauga", state: "ON", region: "Ontario" },
    { city: "Brampton", state: "ON", region: "Ontario" },
    { city: "Hamilton", state: "ON", region: "Ontario" },
    { city: "Winnipeg", state: "MB", region: "Manitoba" },
    { city: "Surrey", state: "BC", region: "British Columbia" },
    { city: "Laval", state: "QC", region: "Quebec" },
  ],
  /**
   * Plazas turísticas densas de España. Sin provincia a propósito: varios
   * nombres provinciales en OSM son bilingües ("Alacant / Alicante") y un
   * nombre que no existe deja el área vacía y devuelve 0 leads. La consulta
   * ya queda acotada a España por el área ISO3166-1.
   */
  ES: [
    { city: "Barcelona", state: "", region: "Cataluña" },
    { city: "Madrid", state: "", region: "Madrid" },
    { city: "Málaga", state: "", region: "Andalucía" },
    { city: "Marbella", state: "", region: "Andalucía" },
    { city: "Benidorm", state: "", region: "Comunidad Valenciana" },
    { city: "Alicante", state: "", region: "Comunidad Valenciana" },
    { city: "Valencia", state: "", region: "Comunidad Valenciana" },
    { city: "Palma", state: "", region: "Islas Baleares" },
    { city: "Las Palmas de Gran Canaria", state: "", region: "Canarias" },
    { city: "Santa Cruz de Tenerife", state: "", region: "Canarias" },
    { city: "Sevilla", state: "", region: "Andalucía" },
    { city: "Granada", state: "", region: "Andalucía" },
    { city: "Salou", state: "", region: "Cataluña" },
    { city: "Girona", state: "", region: "Cataluña" },
  ],
  GB: [
    { city: "London", state: "Greater London", region: "England" },
    { city: "Manchester", state: "Greater Manchester", region: "England" },
    { city: "Birmingham", state: "West Midlands", region: "England" },
    { city: "Leeds", state: "West Yorkshire", region: "England" },
    { city: "Glasgow", state: "Scotland", region: "Scotland" },
    { city: "Liverpool", state: "Merseyside", region: "England" },
    { city: "Sheffield", state: "South Yorkshire", region: "England" },
    { city: "Newcastle upon Tyne", state: "Tyne and Wear", region: "England" },
    { city: "Nottingham", state: "Nottinghamshire", region: "England" },
    { city: "Leicester", state: "Leicestershire", region: "England" },
    { city: "Edinburgh", state: "Scotland", region: "Scotland" },
    { city: "Cardiff", state: "Wales", region: "Wales" },
    { city: "Belfast", state: "Northern Ireland", region: "Northern Ireland" },
    { city: "Southampton", state: "Hampshire", region: "England" },
    { city: "Coventry", state: "West Midlands", region: "England" },
  ],
};

function utcDayNumber(at: Date): number {
  return Math.floor(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()) / 86_400_000);
}

export function dailyNicheKey(at = new Date()): string {
  return at.toISOString().slice(0, 10);
}

/**
 * Auto-select several markets for a country so a run isn't limited to one city.
 * Rotates the window by day so, over time, every listed market is covered.
 */
export function autoSelectMarkets(
  country: DailyNicheCountry,
  at = new Date(),
  count = 3,
): DailyNicheMarket[] {
  const markets = DAILY_MARKETS[country];
  const size = Math.max(1, Math.min(count, markets.length));
  const start = (utcDayNumber(at) * size) % markets.length;
  return Array.from({ length: size }, (_, index) => markets[(start + index) % markets.length]);
}

export function getDailyNiche(country: DailyNicheCountry, at = new Date()) {
  const day = utcDayNumber(at);
  const industry = INDUSTRIES[day % INDUSTRIES.length];
  const markets = DAILY_MARKETS[country];
  const market = markets[day % markets.length];
  return {
    key: dailyNicheKey(at),
    country,
    industry,
    market,
    markets,
    nextUpdateAt: new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate() + 1)),
  };
}

/**
 * Several industries for the same day instead of just one, so the daily cron
 * fans out enough tasks to matter at volume. The first entry always matches
 * `getDailyNiche(...).industry` so the UI's "today's niche" stays consistent
 * with what the cron actually queues first.
 */
export function getDailyNicheIndustries(at = new Date(), count = 4) {
  const day = utcDayNumber(at);
  const size = Math.max(1, Math.min(count, INDUSTRIES.length));
  return Array.from({ length: size }, (_, index) => INDUSTRIES[(day + index) % INDUSTRIES.length]);
}
