import { runScrapeTask } from "./runScrapeTask";
import { runDailyNiche } from "./runDailyNiche";
import { reconcileStuckTasks } from "./reconcileStuckTasks";
import { runEmailEnrichmentBatch } from "./runEmailEnrichmentBatch";
import { runSmartleadSync } from "./smartlead-sync";

export const functions = [
  runScrapeTask,
  runDailyNiche,
  reconcileStuckTasks,
  runEmailEnrichmentBatch,
  runSmartleadSync,
];
