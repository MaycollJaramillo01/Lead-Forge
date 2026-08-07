import { neon } from "@neondatabase/serverless";
const db = neon(process.env.DATABASE_URL!);

const [total, email, verified, enrichment] = await Promise.all([
  db`SELECT COUNT(*)::int AS c FROM leads`,
  db`SELECT COUNT(*)::int AS c FROM leads WHERE email IS NOT NULL`,
  db`SELECT email_verification_status, COUNT(*)::int AS c FROM leads WHERE email IS NOT NULL GROUP BY email_verification_status`,
  db`SELECT email_enrichment_status, COUNT(*)::int AS c FROM leads WHERE email IS NOT NULL GROUP BY email_enrichment_status`,
]);

console.log("=== Leads cold email ===");
console.log("Total leads:", total[0].c);
console.log("Con email:", email[0].c);
console.log("\nVerificación:");
console.table(verified);

// Se consultaba y nunca se mostraba. Es justo el contador que dice cuántos
// leads quedaron atascados en 'retryable' o 'invalid'.
console.log("\nEstado de enriquecimiento:");
console.table(enrichment);

const [confidenceRanges] = await Promise.all([
  db`SELECT CASE 
    WHEN email_confidence >= 80 THEN '80-100'
    WHEN email_confidence >= 50 THEN '50-79'
    WHEN email_confidence >= 1 THEN '1-49'
    ELSE 'sin dato'
  END AS rango, COUNT(*)::int AS c
  FROM leads WHERE email IS NOT NULL GROUP BY rango ORDER BY rango`,
]);

console.log("\nConfianza de email:");
console.table(confidenceRanges);

const [pendingEnrich] = await Promise.all([
  db`SELECT COUNT(*)::int AS c FROM leads WHERE email IS NULL AND email_enrichment_status = 'pending'`,
]);
console.log("\nPendientes de enriquecimiento (sin email):", pendingEnrich[0].c);