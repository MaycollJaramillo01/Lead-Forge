import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { clientIp, isLoginBlocked, recordLoginAttempt } from "@/lib/security/rate-limit";
import { getSql } from "@/lib/db";

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = (user as { id?: string }).id;
        token.role = (user as { role?: string }).role ?? "user";
        token.approved = true;
      }
      // Revalidate role + approval against the DB so a revoked user loses access
      // without waiting for the JWT to expire. Also resolve active workspace.
      if (token.id) {
        try {
          const sql = getSql();
          const rows = (await sql`
            SELECT role, approved FROM users WHERE id = ${token.id as string} LIMIT 1
          `) as Array<Record<string, unknown>>;
          const current = rows[0];
          token.approved = current?.approved === true;
          token.role = token.approved ? (current?.role as string) || "user" : "user";

          // Resolve active workspace: prefer persisted selection, else first membership.
          if (token.approved) {
            const wsRows = (await sql`
              SELECT w.id, w.name
              FROM workspace_members wm
              JOIN workspaces w ON w.id = wm.workspace_id
              WHERE wm.user_id = ${token.id as string}
              ORDER BY wm.added_at ASC
            `) as Array<Record<string, unknown>>;
            const persisted = token.workspaceId
              ? wsRows.find((r) => r.id === token.workspaceId)
              : undefined;
            const active = persisted ?? wsRows[0];
            if (active) {
              token.workspaceId = active.id as string;
              token.workspaceName = active.name as string;
            } else {
              token.workspaceId = undefined;
              token.workspaceName = undefined;
            }
          }
        } catch (err) {
          console.error("[auth] jwt revalidation failed:", err);
          token.approved = false;
          token.role = "user";
          token.workspaceId = undefined;
          token.workspaceName = undefined;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as { id?: string }).id = token.id as string | undefined;
        (session.user as { role?: string }).role = (token.role as string) || "user";
        (session.user as { approved?: boolean }).approved = token.approved === true;
        (session.user as { workspaceId?: string }).workspaceId =
          token.workspaceId as string | undefined;
        (session.user as { workspaceName?: string }).workspaceName =
          token.workspaceName as string | undefined;
      }
      return session;
    },
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Usuario", type: "text" },
        password: { label: "Contraseña", type: "password" },
      },
      async authorize(credentials, request) {
        const email = (credentials?.email as string | undefined)?.trim()?.toLowerCase();
        const password = credentials?.password as string | undefined;
        if (!email || !password) return null;

        const headers = request instanceof Request ? request.headers : new Headers();
        const ip = clientIp(headers);
        const userAgent = headers.get("user-agent");

        try {
          if (await isLoginBlocked(email, ip)) {
            await recordLoginAttempt(email, ip, userAgent, "blocked");
            return null;
          }

          const sql = getSql();
          const rows = await sql`
            SELECT id, email, name, password_hash, role
            FROM users
            WHERE email = ${email}
              AND approved = true
            LIMIT 1
          ` as Array<Record<string, unknown>>;

          const user = rows[0];
          if (!user?.password_hash) {
            await recordLoginAttempt(email, ip, userAgent, "fail");
            return null;
          }

          const valid = await bcrypt.compare(password, user.password_hash as string);
          if (!valid) {
            await recordLoginAttempt(email, ip, userAgent, "fail");
            return null;
          }

          await recordLoginAttempt(email, ip, userAgent, "ok");
          return {
            id: user.id as string,
            email: user.email as string,
            name: (user.name as string) || (user.email as string),
            role: (user.role as string) || "user",
          };
        } catch (err) {
          console.error("[auth] DB error:", err);
          return null;
        }
      },
    }),
  ],
});
