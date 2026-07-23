import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { neon } from "@neondatabase/serverless";
import { clientIp, isLoginBlocked, recordLoginAttempt } from "@/lib/security/rate-limit";

let sqlClient: ReturnType<typeof neon> | null = null;

function getSql(): ReturnType<typeof neon> {
  if (sqlClient) return sqlClient;
  const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not configured");
  sqlClient = neon(connectionString);
  return sqlClient;
}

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
      // without waiting for the JWT to expire.
      if (token.id) {
        try {
          const sql = getSql();
          const rows = (await sql`
            SELECT role, approved FROM users WHERE id = ${token.id as string} LIMIT 1
          `) as Array<Record<string, unknown>>;
          const current = rows[0];
          token.approved = current?.approved === true;
          if (token.approved) token.role = (current?.role as string) || "user";
        } catch (err) {
          console.error("[auth] jwt revalidation failed:", err);
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as { id?: string }).id = token.id as string | undefined;
        (session.user as { role?: string }).role = (token.role as string) || "user";
        (session.user as { approved?: boolean }).approved = token.approved !== false;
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
