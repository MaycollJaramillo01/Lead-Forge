import { getSql } from "@/lib/db";
import { dailyNicheKey, getDailyNiche, type DailyNicheCountry } from "@/lib/markets/dailyNiche";
import { enqueueScrapeTask } from "@/lib/tasks/service";
import { inngest } from "../client";

async function enqueueCountryNiche(country: DailyNicheCountry, at: Date) {
  const daily = getDailyNiche(country, at);
  const sql = getSql();
  const existing = await sql`
    SELECT id FROM scrape_tasks
    WHERE request_payload->>'dailyNicheKey' = ${daily.key}
      AND request_payload->>'country' = ${country}
    LIMIT 1
  ` as Array<Record<string, unknown>>;
  if (existing[0]) return { country, taskId: String(existing[0].id), duplicate: true };

  const taskId = await enqueueScrapeTask({
    provider: "overpass",
    industry: daily.industry.slug,
    country,
    city: daily.market.city,
    state: daily.market.state,
    requirePhone: true,
    dailyNicheKey: daily.key,
  });
  return { country, taskId, duplicate: false };
}

export const runDailyNiche = inngest.createFunction(
  { id: "run-daily-niche", name: "Run daily niche searches", retries: 2 },
  { cron: "0 8 * * *" },
  async ({ step }) => {
    const at = new Date();
    const us = await step.run("queue-us-daily-niche", () => enqueueCountryNiche("US", at));
    const gb = await step.run("queue-gb-daily-niche", () => enqueueCountryNiche("GB", at));
    return { key: dailyNicheKey(at), searches: [us, gb] };
  },
);
