import { marketsForSweep } from "../src/lib/markets/latinoConstruction";
import { runLatinoConstructionTask } from "../src/lib/tasks/runner";

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required for the scheduled sweep");
  }

  const markets = marketsForSweep();
  const results: Array<Record<string, unknown>> = [];

  for (const market of markets) {
    const result = await runLatinoConstructionTask(market.city, market.state);
    results.push({ ...market, ...result });
  }

  const totalLeads = results.reduce((sum, result) => sum + Number(result.leadsCount ?? 0), 0);
  const failed = results.filter((result) => result.status === "error").length;
  console.log(JSON.stringify({ ranAt: new Date().toISOString(), totalLeads, failed, results }, null, 2));

  if (failed === results.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
