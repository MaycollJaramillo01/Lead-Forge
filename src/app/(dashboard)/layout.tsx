import { AppShell } from "@/components/app-shell";
import { LogoMark } from "@/components/logo";
import { redirect } from "next/navigation";
import { requireApprovedSession } from "@/lib/security/session";
import { listAccessibleWorkspaces } from "@/lib/workspaces";
import { OWNER_USER_ID } from "@/lib/auth/owner";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await requireApprovedSession();
  if (!session) redirect("/login");

  // Sin subcuenta no hay nada que mostrar: cada página consulta por
  // workspace_id y devolvería 403 o vacío. Se dice por qué en vez de dejar el
  // panel entero roto sin explicación.
  if (!session.user?.workspaceId) {
    return (
      <main className="grid min-h-dvh place-items-center p-8">
        <div className="max-w-md text-center">
          <LogoMark className="mx-auto h-11 w-11" />
          <h1 className="mt-8 font-display text-xl tracking-[-0.02em]">
            Tu cuenta todavía no tiene subcuenta asignada
          </h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            Un administrador debe agregarte a un espacio de trabajo para que
            puedas ver leads y campañas.
          </p>
        </div>
      </main>
    );
  }

  const workspaces = await listAccessibleWorkspaces(session.user.id!);

  return (
    <AppShell
      isAdmin={session.user?.role === "admin"}
      isOwner={session.user?.id === OWNER_USER_ID}
      workspaces={workspaces}
      activeWorkspaceId={session.user.workspaceId}
    >
      {children}
    </AppShell>
  );
}
