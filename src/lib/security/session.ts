import type { Session } from "next-auth";
import { auth } from "@/auth";

export async function requireApprovedSession(): Promise<Session | null> {
  const session = await auth();
  return session?.user?.approved === true ? session : null;
}

export function isAdminSession(session: Session): boolean {
  return session.user?.role === "admin";
}
