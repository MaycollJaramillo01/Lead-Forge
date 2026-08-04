import { getSql } from "@/lib/db";

export interface WorkspaceShare {
  id: string;
  name: string;
  /** Fracción explícita (0 < x <= 1) o null para repartir lo que quede. */
  share: number | null;
}

export interface WorkspaceAllocation {
  id: string;
  name: string;
  share: number;
  /** Slots enteros que le tocan del total repartido. */
  cap: number;
}

/** Cuota mensual global; 0 o ausente significa "sin tope". */
export function monthlyHunterBudget(): number {
  const cap = Number(process.env.BUDGET_HUNTER_MONTHLY ?? "0");
  return Number.isFinite(cap) && cap > 0 ? Math.trunc(cap) : 0;
}

/**
 * Reparte `total` entre subcuentas según su fracción configurada.
 *
 * Las que tienen `share` explícito se lo llevan; las que están en null se
 * dividen en partes iguales lo que sobra. Si las explícitas suman más de 1
 * —configuración inválida— se escalan hacia abajo en proporción en vez de
 * dejar que la suma pase del presupuesto: sobregirar cuesta plata real, así
 * que el error se paga con menos cuota, no con una factura más alta.
 *
 * Se usa con `total = BUDGET_HUNTER_MONTHLY` para el tope del mes y con
 * `total = tamaño del lote` para repartir una corrida, así ambos números salen
 * de la misma regla y un lote nunca le ofrece slots a quien ya está en su tope.
 */
export function splitHunterShares(
  workspaces: WorkspaceShare[],
  total: number,
): WorkspaceAllocation[] {
  if (!workspaces.length) return [];

  const explicitTotal = workspaces.reduce(
    (sum, workspace) => sum + (workspace.share ?? 0),
    0,
  );
  const scale = explicitTotal > 1 ? 1 / explicitTotal : 1;
  const freeCount = workspaces.filter((workspace) => workspace.share == null).length;
  const remainder = Math.max(0, 1 - explicitTotal * scale);
  const freeShare = freeCount > 0 ? remainder / freeCount : 0;

  return workspaces.map((workspace) => {
    const share = workspace.share == null ? freeShare : workspace.share * scale;
    return {
      id: workspace.id,
      name: workspace.name,
      share,
      cap: Math.floor(total * share),
    };
  });
}

export async function listWorkspaceShares(): Promise<WorkspaceShare[]> {
  const sql = getSql();
  const rows = await sql`
    SELECT id::text AS id, name, hunter_budget_share
    FROM workspaces
    ORDER BY name
  `;
  return (rows as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    name: String(row.name),
    share: row.hunter_budget_share == null ? null : Number(row.hunter_budget_share),
  }));
}

/**
 * Tope mensual de Hunter de una subcuenta. `null` = sin tope configurado, que
 * es lo que devuelve cuando BUDGET_HUNTER_MONTHLY no está puesto.
 */
export async function workspaceHunterCap(workspaceId: string): Promise<number | null> {
  const total = monthlyHunterBudget();
  if (!total) return null;
  const allocations = splitHunterShares(await listWorkspaceShares(), total);
  return allocations.find((allocation) => allocation.id === workspaceId)?.cap ?? 0;
}
