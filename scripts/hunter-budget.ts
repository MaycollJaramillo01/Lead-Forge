/**
 * Reparto del presupuesto mensual de Hunter entre subcuentas.
 *
 *   npm run budget:hunter                    -- muestra el reparto vigente
 *   npm run budget:hunter -- --set Cluster 30 -- fija 30% a esa subcuenta
 *   npm run budget:hunter -- --clear Otra     -- la devuelve al reparto libre
 *
 * Existe porque verificar o corregir esto con psql desde Windows es un dolor y
 * la cuota mal puesta se paga en creditos de Hunter.
 */
import { getSql } from "../src/lib/db";
import { monthlyHunterBudget, splitHunterShares, listWorkspaceShares } from "../src/lib/budget/hunter";

async function setShare(name: string, share: number | null) {
  const sql = getSql();
  const rows = await sql`
    UPDATE workspaces SET hunter_budget_share = ${share}, updated_at = NOW()
    WHERE name ILIKE ${name}
    RETURNING name
  ` as Array<Record<string, unknown>>;
  if (!rows.length) {
    console.error(`No hay ninguna subcuenta que coincida con "${name}".`);
    process.exitCode = 1;
    return;
  }
  for (const row of rows) {
    console.log(`${String(row.name)} -> ${share == null ? "reparto libre" : `${(share * 100).toFixed(0)}%`}`);
  }
}

async function main() {
  const [flag, name, value] = process.argv.slice(2);

  if (flag === "--set") {
    const percent = Number(value);
    if (!name || !Number.isFinite(percent) || percent <= 0 || percent > 100) {
      console.error("Uso: --set <subcuenta> <porcentaje 1-100>");
      process.exitCode = 1;
      return;
    }
    await setShare(name, percent / 100);
  } else if (flag === "--clear") {
    if (!name) {
      console.error("Uso: --clear <subcuenta>");
      process.exitCode = 1;
      return;
    }
    await setShare(name, null);
  } else if (flag) {
    console.error(`Bandera desconocida: ${flag}`);
    process.exitCode = 1;
    return;
  }

  const total = monthlyHunterBudget();
  const workspaces = await listWorkspaceShares();
  const allocations = splitHunterShares(workspaces, total);

  console.log(`\nBUDGET_HUNTER_MONTHLY: ${total || "sin tope configurado"}\n`);
  for (const allocation of allocations) {
    const explicit = workspaces.find((w) => w.id === allocation.id)?.share != null;
    console.log(
      `${allocation.name.padEnd(24)} ${(allocation.share * 100).toFixed(1).padStart(5)}%` +
      `  ${String(allocation.cap).padStart(6)} creditos/mes` +
      `  ${explicit ? "fijo" : "reparto libre"}`,
    );
  }
  const handed = allocations.reduce((sum, a) => sum + a.cap, 0);
  console.log(`\nAsignado: ${handed}${total ? ` de ${total}` : ""}\n`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
