import { INDUSTRIES } from "@/lib/industry/map";

export type DailyNicheCountry = "US" | "GB";

export interface DailyNicheMarket {
  city: string;
  state: string;
  region: string;
}

const DAILY_MARKETS: Record<DailyNicheCountry, DailyNicheMarket[]> = {
  US: [
    { city: "Los Angeles", state: "CA", region: "West" },
    { city: "Houston", state: "TX", region: "Texas" },
    { city: "Miami", state: "FL", region: "Florida" },
    { city: "Chicago", state: "IL", region: "Midwest" },
    { city: "Phoenix", state: "AZ", region: "Southwest" },
  ],
  GB: [
    { city: "London", state: "Greater London", region: "England" },
    { city: "Manchester", state: "Greater Manchester", region: "England" },
    { city: "Birmingham", state: "West Midlands", region: "England" },
    { city: "Leeds", state: "West Yorkshire", region: "England" },
    { city: "Glasgow", state: "Scotland", region: "Scotland" },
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
