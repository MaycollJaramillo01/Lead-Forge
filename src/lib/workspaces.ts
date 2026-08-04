import { getSql } from "@/lib/db";

export interface WorkspaceRef {
  id: string;
  name: string;
}

/** Todas las subcuentas, para los procesos de fondo que no tienen sesión. */
export async function listWorkspaces(): Promise<WorkspaceRef[]> {
  const sql = getSql();
  const rows = await sql`SELECT id::text AS id, name FROM workspaces ORDER BY name`;
  return (rows as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    name: String(row.name),
  }));
}
