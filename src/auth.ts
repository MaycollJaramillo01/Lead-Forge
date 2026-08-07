import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { clientIp, isLoginBlocked, recordLoginAttempt } from "@/lib/security/rate-limit";
import { getSql } from "@/lib/db";
import { listAccessibleWorkspaces } from "@/lib/workspaces";

export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = (user as { id?: string }).id;
        token.role = (user as { role?: string }).role ?? "user";
        token.approved = true;
      }

      // Cambio de subcuenta. Solo se anota la intención: la validación contra
      // las subcuentas accesibles ocurre abajo, contra la base, para que un id
      // inventado no otorgue acceso.
      if (trigger === "update") {
        const requested = (session as { workspaceId?: unknown } | undefined)?.workspaceId;
        if (typeof requested === "string") token.workspaceId = requested;
      }
      // Revalidate role + approval against the DB so a revoked user loses access
      // without waiting for the JWT to expire. Also resolve active workspace.
      if (token.id) {
        try {
          const sql = getSql();
          // Este callback corre en CADA request. Las dos consultas van en
          // paralelo en vez de encadenadas: no se puede fusionarlas sin duplicar
          // en auth.ts la lógica de listAccessibleWorkspaces, que es la única
          // fuente de verdad de a qué subcuentas puede entrar un usuario.
          // La lista se descarta si el usuario resulta no estar aprobado.
          const [rows, wsRows] = await Promise.all([
            sql`
              SELECT role, approved FROM users WHERE id = ${token.id as string} LIMIT 1
            ` as Promise<Array<Record<string, unknown>>>,
            listAccessibleWorkspaces(token.id as string),
          ]);
          const current = rows[0];
          token.approved = current?.approved === true;
          token.role = token.approved ? (current?.role as string) || "user" : "user";

          // Subcuenta activa: se conserva la elegida SOLO si sigue estando
          // entre las accesibles; si no, cae a la primera. Esto es lo que
          // convierte el cambio de subcuenta en algo seguro y lo que revoca el
          // acceso en cuanto se quita una membresía, sin esperar al JWT.
          if (token.approved) {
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
