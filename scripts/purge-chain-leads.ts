/**
 * Detecta (y con --apply elimina) leads que son cadenas nacionales/franquicias.
 * El nicho de Lead-Forge son PyMEs; ver src/lib/markets/chains.ts.
 *
 *   npx tsx scripts/purge-chain-leads.ts                        # solo reporta, todas las subcuentas
 *   npx tsx scripts/purge-chain-leads.ts --workspace mao-agency # acota a una subcuenta
 *   npx tsx scripts/purge-chain-leads.ts --apply                # elimina (task_leads cae en cascada)
 */
import "dotenv/config";
import { detectNationalChain } from "../src/lib/markets/chains";
import { getSql } from "../src/lib/db";

async function main() {
  const apply = process.argv.includes("--apply");
  // Sin --workspace el barrido es global: al ampliar la lista de cadenas eso
  // puede borrar leads de subcuentas ajenas a lo que se está revisando.
  const workspaceFlag = process.argv.indexOf("--workspace");
  const workspaceSlug = workspaceFlag === -1 ? null : process.argv[workspaceFlag + 1];
  if (workspaceFlag !== -1 && !workspaceSlug) throw new Error("--workspace necesita un slug.");

  const sql = getSql();
  const rows = (workspaceSlug
    ? await sql`
        SELECT l.id, l.name, l.website, l.source_metadata->'rawTags' AS raw_tags
        FROM leads l JOIN workspaces w ON w.id = l.workspace_id
        WHERE w.slug = ${workspaceSlug}
      `
    : await sql`
        SELECT id, name, website, source_metadata->'rawTags' AS raw_tags
        FROM leads
      `) as Array<{ id: string; name: string; website: string | null; raw_tags: Record<string, unknown> | null }>;

  console.log(workspaceSlug ? `Subcuenta: ${workspaceSlug}` : "Subcuenta: todas");

  const chains: Array<{ id: string; name: string; reason: string }> = [];
  const byReason = new Map<string, number>();
  for (const row of rows) {
    const check = detectNationalChain({
      businessName: row.name,
      website: row.website,
      rawTags: row.raw_tags ?? undefined,
    });
    if (check.isChain) {
      chains.push({ id: String(row.id), name: row.name, reason: check.reason ?? "?" });
      byReason.set(check.reason ?? "?", (byReason.get(check.reason ?? "?") ?? 0) + 1);
    }
  }

  console.log(`Leads totales: ${rows.length}`);
  console.log(`Cadenas detectadas: ${chains.length}`);
  for (const [reason, count] of byReason) console.log(`  ${reason}: ${count}`);
  const names = new Map<string, number>();
  for (const c of chains) names.set(c.name, (names.get(c.name) ?? 0) + 1);
  const top = [...names.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25);
  console.log("Top nombres:");
  for (const [name, count] of top) console.log(`  ${count.toString().padStart(4)}  ${name}`);

  if (!apply) {
    console.log("\nModo reporte. Ejecuta con --apply para eliminarlas.");
    return;
  }

  let deleted = 0;
  for (let index = 0; index < chains.length; index += 500) {
    const batch = chains.slice(index, index + 500).map((c) => c.id);
    const result = await sql`DELETE FROM leads WHERE id = ANY(${batch}::bigint[]) RETURNING id`;
    deleted += (result as unknown[]).length;
  }
  console.log(`Eliminados: ${deleted}`);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
