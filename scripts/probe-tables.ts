import { neon } from "@neondatabase/serverless";
const db = neon(process.env.DATABASE_URL!);
for (const t of ["export_history", "smartlead_sync_runs", "scrape_tasks"]) {
  const r = await db`
    SELECT column_name, data_type
    FROM information_schema.columns
    WHERE table_name = ${t}
    ORDER BY ordinal_position
  `;
  console.log(`\n=== ${t} ===`);
  console.table(r);
}