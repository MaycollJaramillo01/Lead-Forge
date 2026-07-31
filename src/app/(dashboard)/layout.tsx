import { AppShell } from "@/components/app-shell";
import { redirect } from "next/navigation";
import { requireApprovedSession } from "@/lib/security/session";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await requireApprovedSession();
  if (!session) redirect("/login");
  return <AppShell isAdmin={session.user?.role === "admin"}>{children}</AppShell>;
}
