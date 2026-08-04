import { neon } from "@neondatabase/serverless";
const db = neon(process.env.DATABASE_URL!);
const r = await db`SELECT dnc_status, COUNT(*)::int AS c FROM leads WHERE phone_e164 IS NOT NULL GROUP BY dnc_status`;
console.table(r);
const r2 = await db`SELECT COUNT(*)::int AS c FROM contact_suppressions`;
console.log("contact_suppressions:", r2[0]?.c);