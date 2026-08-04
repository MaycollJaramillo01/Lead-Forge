import { neon } from "@neondatabase/serverless";
const db = neon(process.env.DATABASE_URL!);

const mayor = await db`SELECT id FROM users WHERE email = 'Maycolljaramillo01@gmail.com'`;
if (!mayor.length) { console.log("User not found"); process.exit(1); }
const uid = mayor[0].id as string;

const ws = await db`SELECT id, slug FROM workspaces`;
for (const w of ws) {
  await db`
    INSERT INTO workspace_members (workspace_id, user_id, role)
    VALUES (${w.id as string}, ${uid}, 'admin')
    ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = 'admin'
  `;
  console.log(`✓ Maycoll → ${w.slug} (admin)`);
}

// Also assign 'info@cluster.marketing' to Cluster
const cluster = await db`SELECT id FROM workspaces WHERE slug = 'cluster'`;
if (cluster.length) {
  const mike = await db`SELECT id FROM users WHERE email = 'Mike'`;
  if (mike.length) {
    await db`
      INSERT INTO workspace_members (workspace_id, user_id, role)
      VALUES (${cluster[0].id as string}, ${mike[0].id as string}, 'member')
      ON CONFLICT (workspace_id, user_id) DO NOTHING
    `;
    console.log("✓ Mike → Cluster (member)");
  }
  const info = await db`SELECT id FROM users WHERE email = 'info@cluster.marketing'`;
  if (info.length) {
    await db`
      INSERT INTO workspace_members (workspace_id, user_id, role)
      VALUES (${cluster[0].id as string}, ${info[0].id as string}, 'member')
      ON CONFLICT (workspace_id, user_id) DO NOTHING
    `;
    console.log("✓ info@cluster.marketing → Cluster (member)");
  }
}

console.log("\n=== Final verification ===");
const v = await db`
  SELECT w.name AS workspace, wm.user_id, u.email, wm.role
  FROM workspace_members wm
  JOIN workspaces w ON w.id = wm.workspace_id
  JOIN users u ON u.id = wm.user_id
  ORDER BY w.name, wm.role
`;
console.table(v);