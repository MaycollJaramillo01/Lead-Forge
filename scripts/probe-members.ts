import { neon } from "@neondatabase/serverless";
const db = neon(process.env.DATABASE_URL!);
const r = await db`
  SELECT column_name, data_type
  FROM information_schema.columns
  WHERE table_name = 'workspace_members'
  ORDER BY ordinal_position
`;
console.table(r);