import "dotenv/config";
import { getSql } from "@/lib/db";
import { marketsForSweep } from "@/src/lib/markets/latinoConstruction";
import { enqueueScrapeTask } from "@/src/lib/tasks/service";

async function main() {
  const sql = getSql();
  
  // Get workspace IDs for Cluster and Test1
  const workspaceNames = ['cluster', 'test1'];
  const workspaces: Record<string, string> = {}; // slug -> id
  
  for (const slug of workspaceNames) {
    const result = await sql`SELECT id FROM workspaces WHERE slug = ${slug}`;
    if (result.length === 0) {
      console.error(`Workspace with slug '${slug}' not found`);
      process.exit(1);
    }
    workspaces[slug] = result[0].id as string;
    console.log(`Found workspace '${slug}' with ID: ${workspaces[slug]}`);
  }

  // Get Latino construction markets
  const markets = marketsForSweep();
  const results: Array<Record<string, unknown>> = [];

  // For each workspace, enqueue tasks for all markets
  for (const [slug, workspaceId] of Object.entries(workspaces)) {
    console.log(`\nProcessing workspace: ${slug} (ID: ${workspaceId})`);
    
    for (const market of markets) {
      const taskId = await enqueueScrapeTask({
        provider: "latino_construction",
        industry: "contractors",
        city: market.city,
        state: market.state,
        workspaceId: workspaceId, // Specify the workspace
      });
      
      results.push({ 
        workspace: slug,
        workspaceId,
        ...market, 
        taskId, 
        status: "queued" 
      });
      
      console.log(`  Queued task for ${market.city}, ${market.state}: ${taskId}`);
    }
  }

  console.log(`\n��✓ Queued ${results.length} tasks across ${Object.keys(workspaces).length} workspaces`);
  console.log(JSON.stringify({ 
    ranAt: new Date().toISOString(), 
    workspaces: Object.keys(workspaces),
    queued: results.length, 
    results 
  }, null, 2));
}

main().catch((error) => {
  console.error("Error:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});