import { getSql } from "@/lib/db";
import { OWNER_USER_ID } from "@/lib/auth/owner";

export interface WorkspaceRef {
  id: string;
  name: string;
  slug?: string;
}

/**
 * Subcuentas a las que un usuario puede entrar, en el orden en que se muestran
 * en el selector. El dueño las ve todas aunque no sea miembro; el resto, solo
 * aquellas donde tiene membresía.
 *
 * Es la única fuente de verdad de "a dónde puede cambiar": el server action de
 * cambio valida contra esta lista, así que un id enviado a mano no sirve.
 */
export async function listAccessibleWorkspaces(userId: string): Promise<WorkspaceRef[]> {
  const sql = getSql();
  const rows = userId === OWNER_USER_ID
    ? await sql`SELECT id::text AS id, name FROM workspaces ORDER BY name`
    : await sql`
        SELECT w.id::text AS id, w.name
        FROM workspace_members wm
        JOIN workspaces w ON w.id = wm.workspace_id
        WHERE wm.user_id = ${userId}
        ORDER BY w.name
      `;
  return (rows as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    name: String(row.name),
  }));
}

/** Nombre de una subcuenta, para poder decir en pantalla sobre cuál se opera. */
export async function getWorkspaceName(workspaceId: string): Promise<string | null> {
  const sql = getSql();
  const rows = await sql`SELECT name FROM workspaces WHERE id = ${workspaceId} LIMIT 1`;
  const row = (rows as Array<Record<string, unknown>>)[0];
  return row ? String(row.name) : null;
}

/**
 * Subcuenta donde aterriza lo que se captura sin sesión (crons y scripts).
 * Todo lo que no venga con subcuenta explícita queda guardado aquí.
 */
export const DEFAULT_WORKSPACE_SLUG = "cluster";

export async function getDefaultWorkspaceId(): Promise<string> {
  const sql = getSql();
  const rows = await sql`SELECT id::text AS id FROM workspaces WHERE slug = ${DEFAULT_WORKSPACE_SLUG} LIMIT 1`;
  const row = (rows as Array<Record<string, unknown>>)[0];
  if (!row) throw new Error(`No existe la subcuenta "${DEFAULT_WORKSPACE_SLUG}"`);
  return String(row.id);
}

/**
 * Todas las subcuentas, para los procesos de fondo que no tienen sesión.
 * Incluye el slug porque es la clave con la que el barrido en volumen busca el
 * perfil de captura de cada cliente (WORKSPACE_CAPTURE_PROFILES).
 */
export async function listWorkspaces(): Promise<Required<WorkspaceRef>[]> {
  const sql = getSql();
  const rows = await sql`SELECT id::text AS id, name, slug FROM workspaces ORDER BY name`;
  return (rows as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    name: String(row.name),
    slug: String(row.slug),
  }));
}
