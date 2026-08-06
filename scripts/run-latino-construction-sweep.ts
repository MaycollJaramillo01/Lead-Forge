import "dotenv/config";
import { marketsForSweep } from "../src/lib/markets/latinoConstruction";
import { enqueueScrapeTask } from "../src/lib/tasks/service";

// Cada oficio consulta etiquetas OSM distintas, así que tres industrias no son
// tres veces la misma búsqueda. Sin workspaceId: la captura cae en Cluster.
const INDUSTRIES = ["contractors", "roofing", "painting"] as const;

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required for the scheduled sweep");
  }

  const markets = marketsForSweep();
  const results: Array<Record<string, unknown>> = [];

  for (const market of markets) {
    for (const industry of INDUSTRIES) {
      const taskId = await enqueueScrapeTask({
        provider: "latino_construction",
        industry,
        city: market.city,
        state: market.state,
      });
      results.push({ ...market, industry, taskId, status: "queued" });
    }
  }

  console.log(JSON.stringify({ ranAt: new Date().toISOString(), queued: results.length, results }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
