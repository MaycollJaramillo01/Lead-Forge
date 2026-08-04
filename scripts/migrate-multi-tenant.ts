import { neon } from "@neondatabase/serverless";
const db = neon(process.env.DATABASE_URL!);

console.log("=== Multi-tenant migration ===");

// 1. Create workspaces table
console.log("1/6 Creating workspaces table...");
await db`
  CREATE TABLE IF NOT EXISTS workspaces (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`;
console.log("  ✓ workspaces table created");

// 2. Create workspace_members join table
console.log("2/6 Creating workspace_members table...");
await db`
  CREATE TABLE IF NOT EXISTS workspace_members (
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL DEFAULT 'member',
    added_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (workspace_id, user_id)
  )
`;
console.log("  ✓ workspace_members table created");

// 3. Add workspace_id to leads
console.log("3/6 Adding workspace_id to leads...");
await db`ALTER TABLE leads ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES workspaces(id) ON DELETE SET NULL`;
await db`CREATE INDEX IF NOT EXISTS idx_leads_workspace ON leads(workspace_id)`;
console.log("  ✓ workspace_id added to leads");

// 4. Add workspace_id to scrape_tasks
console.log("4/6 Adding workspace_id to scrape_tasks...");
await db`ALTER TABLE scrape_tasks ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES workspaces(id) ON DELETE SET NULL`;
await db`CREATE INDEX IF NOT EXISTS idx_scrape_tasks_workspace ON scrape_tasks(workspace_id)`;
console.log("  ✓ workspace_id added to scrape_tasks");

// 5. Add workspace_id to export_history
console.log("5/6 Adding workspace_id to export_history...");
await db`ALTER TABLE export_history ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES workspaces(id) ON DELETE SET NULL`;
await db`CREATE INDEX IF NOT EXISTS idx_export_history_workspace ON export_history(workspace_id)`;
console.log("  ✓ workspace_id added to export_history");

// 6. Add workspace_id to smartlead_sync_runs
console.log("6/6 Adding workspace_id to smartlead_sync_runs...");
await db`ALTER TABLE smartlead_sync_runs ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES workspaces(id) ON DELETE SET NULL`;
await db`CREATE INDEX IF NOT EXISTS idx_smartlead_sync_runs_workspace ON smartlead_sync_runs(workspace_id)`;
console.log("  ✓ workspace_id added to smartlead_sync_runs");

console.log("\n=== Migration complete ===");