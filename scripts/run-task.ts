import "dotenv/config";
import { executeScrapeTask } from "../src/lib/tasks/runner";

// Ejecuta (o reintenta) tareas existentes por id, sin depender de Inngest.
// Uso: tsx scripts/run-task.ts <taskId> [<taskId> ...]
async function main() {
  const ids = process.argv.slice(2);
  if (!ids.length) throw new Error("Pasa al menos un taskId como argumento.");

  for (const id of ids) {
    try {
      const result = await executeScrapeTask(id);
      console.log(`OK  ${id} -> ${result.leadsCount} leads (${result.status})`);
    } catch (error) {
      console.log(`ERR ${id} -> ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
