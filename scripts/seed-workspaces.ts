import { neon } from "@neondatabase/serverless";
const db = neon(process.env.DATABASE_URL!);

console.log("=== Seed workspaces ===");

// 1. Create 3 workspaces
const workspaces = [
  { name: "Cluster", slug: "cluster" },
  { name: "Test1", slug: "test1" },
  { name: "MAO AGENCY", slug: "mao-agency" },
];

const created: Record<string, string> = {};
for (const ws of workspaces) {
  const existing = await db`SELECT id FROM workspaces WHERE slug = ${ws.slug}`;
  if (existing.length) {
    created[ws.slug] = existing[0].id as string;
    console.log(`  ${ws.name} already exists: ${created[ws.slug]}`);
  } else {
    const r = await db`INSERT INTO workspaces (name, slug) VALUES (${ws.name}, ${ws.slug}) RETURNING id`;
    created[ws.slug] = r[0].id as string;
    console.log(`  ✓ created ${ws.name}: ${created[ws.slug]}`);
  }
}

// 2. Migrate all existing data to Cluster workspace
const clusterId = created["cluster"]!;
console.log(`\n2/3 Migrating all existing data to workspace ${clusterId} (Cluster)...`);

// Leads (only those without workspace_id)
const l = await db`
  UPDATE leads SET workspace_id = ${clusterId}
  WHERE workspace_id IS NULL
  RETURNING id
`;
console.log(`  leads affected: ${l.length}`);

// Scrape tasks
const t = await db`
  UPDATE scrape_tasks SET workspace_id = ${clusterId}
  WHERE workspace_id IS NULL
  RETURNING id
`;
console.log(`  scrape_tasks affected: ${t.length}`);

// Export history
const e = await db`
  UPDATE export_history SET workspace_id = ${clusterId}
  WHERE workspace_id IS NULL
  RETURNING id
`;
console.log(`  export_history affected: ${e.length}`);

// Smartlead sync runs
const s = await db`
  UPDATE smartlead_sync_runs SET workspace_id = ${clusterId}
  WHERE workspace_id IS NULL
  RETURNING id
`;
console.log(`  smartlead_sync_runs affected: ${s.length}`);

// 3. Assign Maycoll.jaramillo@gmail.com as admin to all workspaces
console.log("\n3/3 Assigning MaycollJaramillo as admin to all workspaces...");
const maycoll = await db`SELECT id FROM users WHERE email = 'maycoll.jaramillo@gmail.com'`;
if (maycoll.length) {
  const uid = maycoll[0].id as string;
  for (const slug of Object.keys(created)) {
    await db`
      INSERT INTO workspace_members (workspace_id, user_id, role)
      VALUES (${created[slug]}, ${uid}, 'admin')
      ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = 'admin'
    `;
    console.log(`  ✓ Maycoll → ${slug} (admin)`);
  }
} else {
  console.log("  ⚠️ User maycoll.jaramillo@gmail.com not found in users table");
}

// 4. Verify
console.log("\n=== Verification ===");
const verify = await db`
  SELECT w.name AS workspace, COUNT(l.id)::int AS leads,
    COUNT(s.id)::int AS tasks
  FROM workspaces w
  LEFT JOIN leads l ON l.workspace_id = w.id
  LEFT JOIN scrape_tasks s ON s.workspace_id = w.id
  GROUP BY w.name
  ORDER BY w.name
`;
console.table(verify);

console.log("\n=== Done ===");