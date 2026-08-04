"use server";

import { revalidatePath } from "next/cache";
import { auth, unstable_update } from "@/auth";
import { listAccessibleWorkspaces } from "@/lib/workspaces";
import { recordSecurityEvent } from "@/lib/security/audit-log";

/**
 * Cambia la subcuenta activa de la sesión.
 *
 * El id llega del cliente, así que se valida contra las subcuentas accesibles
 * del usuario antes de tocar nada: sin esta comprobación, cualquiera podría
 * postear el id de otra subcuenta y leer su inventario entero.
 */
export async function switchWorkspace(workspaceId: string): Promise<{ error?: string }> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId || session?.user?.approved !== true) return { error: "No autorizado" };

  const accessible = await listAccessibleWorkspaces(userId);
  const target = accessible.find((workspace) => workspace.id === workspaceId);
  if (!target) return { error: "No tienes acceso a esa subcuenta" };

  await unstable_update({ workspaceId: target.id } as never);

  await recordSecurityEvent({
    actorUserId: userId,
    action: "workspace.switch",
    targetType: "workspace",
    targetId: target.id,
    metadata: { name: target.name },
  });

  // Las páginas son server components con datos por subcuenta: sin esto
  // seguirían mostrando el inventario de la anterior desde caché.
  revalidatePath("/", "layout");
  return {};
}
