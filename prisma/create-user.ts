import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import bcrypt from "bcryptjs";
import "dotenv/config";

const [, , name, rawEmail, password] = process.argv;

if (!name || !rawEmail || !password) {
  console.error("Uso: tsx prisma/create-user.ts <nombre> <email> <contraseña>");
  process.exit(1);
}
if (password.length < 12) {
  console.error("La contraseña debe tener al menos 12 caracteres.");
  process.exit(1);
}

async function main() {
  const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");
  const sql = neon(connectionString);
  const email = rawEmail.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, 12);
  const rows = await sql`
    INSERT INTO users (id, name, email, password_hash, role, approved, updated_at)
    VALUES (${randomUUID()}, ${name.trim()}, ${email}, ${passwordHash}, 'admin', true, NOW())
    ON CONFLICT (email) DO UPDATE SET
      name = EXCLUDED.name,
      password_hash = EXCLUDED.password_hash,
      role = 'admin',
      approved = true,
      updated_at = NOW()
    RETURNING id, name, email, approved
  `;
  const [user] = rows as Array<Record<string, unknown>>;
  console.log(`✓ Usuario "${user.name}" (${user.email}) creado y aprobado.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
