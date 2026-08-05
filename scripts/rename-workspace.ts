import { getSql } from "../src/lib/db";

// Renombra una subcuenta. Uso:
//   tsx --env-file=.env scripts/rename-workspace.ts <slug-actual> "<Nombre nuevo>" [slug-nuevo]
async function main() {
  const [currentSlug, newName, newSlug] = process.argv.slice(2);
  if (!currentSlug || !newName) {
    throw new Error('Uso: rename-workspace.ts <slug-actual> "<Nombre nuevo>" [slug-nuevo]');
  }

  const sql = getSql();
  const rows = (await sql`
    UPDATE workspaces
    SET name = ${newName}, slug = ${newSlug ?? currentSlug}
    WHERE slug = ${currentSlug}
    RETURNING id::text AS id, slug, name
  `) as Array<{ id: string; slug: string; name: string }>;

  if (!rows.length) throw new Error(`No existe ninguna subcuenta con slug "${currentSlug}".`);
  console.log(`OK ${rows[0].id} -> ${rows[0].name} (${rows[0].slug})`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
