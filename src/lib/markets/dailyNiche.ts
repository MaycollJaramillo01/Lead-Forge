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
    // Ampliación 2026-08-18, verificada una por una contra Nominatim. Con 14
    // ciudades × 8 rubros MAO tenía 112 combinaciones contra 2.400 turnos por
    // ventana de dedupe: se quedaba sin material a los pocos días.
    { city: "Zaragoza", state: "", region: "España" },
    { city: "Murcia", state: "", region: "España" },
    { city: "Bilbao", state: "", region: "España" },
    { city: "Valladolid", state: "", region: "España" },
    { city: "Córdoba", state: "", region: "España" },
    { city: "Vigo", state: "", region: "España" },
    { city: "Gijón", state: "", region: "España" },
    { city: "Vitoria-Gasteiz", state: "", region: "España" },
    { city: "A Coruña", state: "", region: "España" },
    { city: "Oviedo", state: "", region: "España" },
    { city: "Santander", state: "", region: "España" },
    { city: "Almería", state: "", region: "España" },
    { city: "Donostia / San Sebastián", state: "", region: "España" },
    { city: "Cádiz", state: "", region: "España" },
    { city: "Tarragona", state: "", region: "España" },
    { city: "Lleida", state: "", region: "España" },
    { city: "Huelva", state: "", region: "España" },
    { city: "Jaén", state: "", region: "España" },
    { city: "Logroño", state: "", region: "España" },
    { city: "Badajoz", state: "", region: "España" },
    { city: "Salamanca", state: "", region: "España" },
    { city: "Burgos", state: "", region: "España" },
    { city: "León", state: "", region: "España" },
    { city: "Cáceres", state: "", region: "España" },
    { city: "Toledo", state: "", region: "España" },
    { city: "Segovia", state: "", region: "España" },
    { city: "Ávila", state: "", region: "España" },
    { city: "Ronda", state: "", region: "España" },
    { city: "Nerja", state: "", region: "España" },
    { city: "Torremolinos", state: "", region: "España" },
    { city: "Fuengirola", state: "", region: "España" },
    { city: "Estepona", state: "", region: "España" },
    { city: "Eivissa", state: "", region: "España" },
    { city: "Maó", state: "", region: "España" },
    { city: "Lloret de Mar", state: "", region: "España" },
    { city: "Sitges", state: "", region: "España" },
    { city: "Tossa de Mar", state: "", region: "España" },
    { city: "Calp", state: "", region: "España" },
    { city: "Dénia", state: "", region: "España" },
    { city: "Altea", state: "", region: "España" },
    { city: "Torrevieja", state: "", region: "España" },
    { city: "Gandia", state: "", region: "España" },
    { city: "Cambrils", state: "", region: "España" },
    { city: "Sanxenxo", state: "", region: "España" },
    { city: "Mérida", state: "", region: "España" },
    { city: "Albacete", state: "", region: "España" },
    // Nombres bilingües: OSM guarda las dos lenguas en el mismo tag `name`,
    // así que el nombre corriente por sí solo no encuentra el área.
    { city: "Elx / Elche", state: "", region: "Comunidad Valenciana" },
    { city: "Pamplona / Iruña", state: "", region: "Navarra" },
    { city: "Xàbia / Jávea", state: "", region: "Comunidad Valenciana" },
    { city: "Peníscola / Peñíscola", state: "", region: "Comunidad Valenciana" },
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
    // Ampliación 2026-08-18, verificada contra Nominatim (37 de 60; las
    // descartadas son autoridades unitarias cuyo límite se llama distinto —
    // Bristol, Derby, Brighton… — y entran cuando se verifique su nombre).
    // Sin provincia: el área de país ya acota y varias de estas ciudades son
    // autoridades unitarias que no caen dentro de su condado histórico.
    { city: "Bradford", state: "", region: "England" },
    { city: "Stoke-on-Trent", state: "", region: "England" },
    { city: "Wolverhampton", state: "", region: "England" },
    { city: "Plymouth", state: "", region: "England" },
    { city: "Portsmouth", state: "", region: "England" },
    { city: "Norwich", state: "", region: "England" },
    { city: "Sunderland", state: "", region: "England" },
    { city: "Ipswich", state: "", region: "England" },
    { city: "Oxford", state: "", region: "England" },
    { city: "Cambridge", state: "", region: "England" },
    { city: "Reading", state: "", region: "England" },
    { city: "Slough", state: "", region: "England" },
    { city: "Bolton", state: "", region: "England" },
    { city: "Preston", state: "", region: "England" },
    { city: "Stockport", state: "", region: "England" },
    { city: "Wigan", state: "", region: "England" },
    { city: "Oldham", state: "", region: "England" },
    { city: "Rotherham", state: "", region: "England" },
    { city: "Doncaster", state: "", region: "England" },
    { city: "Barnsley", state: "", region: "England" },
    { city: "Walsall", state: "", region: "England" },
    { city: "Dudley", state: "", region: "England" },
    { city: "Northampton", state: "", region: "England" },
    { city: "Swindon", state: "", region: "England" },
    { city: "Warrington", state: "", region: "England" },
    { city: "Basildon", state: "", region: "England" },
    { city: "Colchester", state: "", region: "England" },
    { city: "Exeter", state: "", region: "England" },
    { city: "Gloucester", state: "", region: "England" },
    { city: "Chelmsford", state: "", region: "England" },
    { city: "Southend-on-Sea", state: "", region: "England" },
    { city: "Burnley", state: "", region: "England" },
    { city: "Rochdale", state: "", region: "England" },
    { city: "Salford", state: "", region: "England" },
    { city: "Newport", state: "", region: "England" },
    { city: "Lincoln", state: "", region: "England" },
    { city: "Worcester", state: "", region: "England" },
    { city: "Aberdeen City", state: "", region: "Scotland" },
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
