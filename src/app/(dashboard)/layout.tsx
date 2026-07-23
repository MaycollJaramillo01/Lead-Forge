import { AppShell } from "@/components/app-shell";
import { redirect } from "next/navigation";
import { auth } from "@/auth";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session) redirect("/login");
  // A revoked user keeps a valid JWT until it expires; the session callback
  // flags approved=false so we bounce them out here.
  if (session.user?.approved === false) redirect("/login");
  return <AppShell isAdmin={session.user?.role === "admin"}>{children}</AppShell>;
}
