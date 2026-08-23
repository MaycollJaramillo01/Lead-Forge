/**
 * Corrida manual de la recuperación de teléfonos. La lógica vive en
 * src/lib/enrichment/phoneBackfill.ts y la comparte el cron diario
 * (paso de runEmailEnrichmentBatch), así que ambos hacen exactamente lo
 * mismo. Este script sirve para adelantar trabajo o apuntar a un país.
 *
 *   npm run leads:backfill-phones
 *   npm run leads:backfill-phones -- --limit=200 --country=GB
 */
import { runPhoneBackfill } from "../src/lib/enrichment/phoneBackfill";

function numberArg(name: string, fallback: number, min: number, max: number): number {
  const raw = process.argv.find((v) => v.startsWith(`--${name}=`))?.slice(name.length + 3);
  const value = Number(raw ?? fallback);
  return Number.isFinite(value) ? Math.max(min, Math.min(max, Math.trunc(value))) : fallback;
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  const limit = numberArg("limit", 100, 1, 500);
  const country = process.argv.find((v) => v.startsWith("--country="))?.slice("--country=".length).toUpperCase() ?? null;
  console.log(JSON.stringify({ limit, country: country ?? "todos" }));
  console.log(JSON.stringify(await runPhoneBackfill(limit, country)));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
