import { getSql } from "../src/lib/db";

// Solo lectura: por qué el enriquecimiento de email no produce resultados.
const sql = getSql();

console.log("=== Estado de enriquecimiento por subcuenta ===");
console.table(await sql`
  SELECT w.name AS subcuenta, l.email_enrichment_status AS estado,
         COUNT(*)::int AS leads,
         COUNT(*) FILTER (WHERE NULLIF(TRIM(l.email), '') IS NOT NULL)::int AS con_email
  FROM leads l JOIN workspaces w ON w.id = l.workspace_id
  GROUP BY w.name, l.email_enrichment_status
  ORDER BY w.name, leads DESC
`);

console.log("=== Últimos errores de enriquecimiento ===");
console.table(await sql`
  SELECT email_enrichment_error AS error, COUNT(*)::int AS veces,
         MAX(email_enrichment_next_attempt_at) AS proximo_intento
  FROM leads
  WHERE email_enrichment_error IS NOT NULL
  GROUP BY email_enrichment_error
  ORDER BY veces DESC
  LIMIT 10
`);

console.log("=== Intentos acumulados ===");
console.table(await sql`
  SELECT email_enrichment_attempts AS intentos, COUNT(*)::int AS leads
  FROM leads GROUP BY email_enrichment_attempts ORDER BY intentos LIMIT 10
`);

console.log("=== Claves configuradas ===");
console.table([{
  HUNTER_API_KEY: process.env.HUNTER_API_KEY ? `sí (${process.env.HUNTER_API_KEY.length} chars)` : "VACÍA",
  BUDGET_HUNTER_MONTHLY: process.env.BUDGET_HUNTER_MONTHLY ?? "(sin definir)",
  EMAIL_ENRICHMENT_DAILY_LIMIT: process.env.EMAIL_ENRICHMENT_DAILY_LIMIT ?? "(sin definir)",
}]);
