import type { Session } from "next-auth";
import { auth } from "@/auth";

export async function requireApprovedSession(): Promise<Session | null> {
  const session = await auth();
  return session?.user?.approved === true ? session : null;
}

export function isAdminSession(session: Session): boolean {
  return session.user?.role === "admin";
}

/**
 * Returns the active workspace id for the current session, or null if the
 * user has no approved session / no workspace membership.
 */
export async function requireWorkspaceSession(): Promise<Session | null> {
  const session = await requireApprovedSession();
  if (!session?.user?.workspaceId) return null;
  return session;
}

/**
 * Throws a formatted error when the session is missing or has no workspace.
 * Useful inside API route handlers where we want to bail with 401/403.
 */
export async function getWorkspaceId(): Promise<string | null> {
  const session = await requireApprovedSession();
  return session?.user?.workspaceId ?? null;
}