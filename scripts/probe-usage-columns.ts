import { getSql } from "../src/lib/db";

// Solo lectura: migraciones aplicadas vs. carpeta, y estado del log de consumo.
const sql = getSql();

console.log("=== Migraciones aplicadas en la base ===");
console.table(await sql`
  SELECT migration_name, finished_at IS NOT NULL AS ok, rolled_back_at
  FROM _prisma_migrations
  ORDER BY started_at DESC
  LIMIT 8
`);

console.log("=== Columnas de api_usage_logs ===");
console.table(await sql`
  SELECT column_name FROM information_schema.columns
  WHERE table_name = 'api_usage_logs' ORDER BY ordinal_position
`);

console.log("=== workspaces.hunter_budget_share existe? ===");
console.table(await sql`
  SELECT column_name FROM information_schema.columns
  WHERE table_name = 'workspaces'
`);

console.log("=== Último consumo registrado por proveedor ===");
console.table(await sql`
  SELECT provider, COUNT(*)::int AS registros, MAX(created_at) AS ultimo
  FROM api_usage_logs GROUP BY provider ORDER BY ultimo DESC
`);
