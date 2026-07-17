import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { neon } from "@neondatabase/serverless";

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
  providers: [
    Credentials({
      credentials: {
        email: { label: "Usuario", type: "text" },
        password: { label: "Contraseña", type: "password" },
      },
      async authorize(credentials) {
        const email = (credentials?.email as string | undefined)?.trim();
        const password = credentials?.password as string | undefined;
        if (!email || !password) return null;

        try {
          const sql = getSql();
          const rows = await sql`
            SELECT id, email, name, password_hash
            FROM users
            WHERE email = ${email}
              AND approved = true
            LIMIT 1
          ` as Array<Record<string, unknown>>;

          const user = rows[0];
          if (!user?.password_hash) return null;

          const valid = await bcrypt.compare(password, user.password_hash as string);
          if (!valid) return null;

          return {
            id: user.id as string,
            email: user.email as string,
            name: (user.name as string) || (user.email as string),
          };
        } catch (err) {
          console.error("[auth] DB error:", err);
          return null;
        }
      },
    }),
  ],
});
