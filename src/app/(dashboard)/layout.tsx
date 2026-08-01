import { AppShell } from "@/components/app-shell";
import { redirect } from "next/navigation";
import { requireApprovedSession } from "@/lib/security/session";
import { OWNER_USER_ID } from "@/lib/auth/owner";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await requireApprovedSession();
  if (!session) redirect("/login");
  return (
    <AppShell isAdmin={session.user?.role === "admin"} isOwner={session.user?.id === OWNER_USER_ID}>
      {children}
    </AppShell>
  );
}
