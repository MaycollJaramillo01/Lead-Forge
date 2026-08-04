import { neon } from "@neondatabase/serverless";
const db = neon(process.env.DATABASE_URL!);

// Check users
const u = await db`SELECT id, email, role FROM users ORDER BY created_at`;
console.table(u);

// Verify migration
const v = await db`
  SELECT w.name, COUNT(l.id)::int AS leads
  FROM workspaces w
  LEFT JOIN leads l ON l.workspace_id = w.id
  GROUP BY w.name, w.id
`;
console.table(v);

// Check if leads got workspace_id
const c = await db`
  SELECT COUNT(*)::int AS c, COUNT(*) FILTER (WHERE workspace_id IS NOT NULL)::int AS with_ws
  FROM leads
`;
console.table(c);