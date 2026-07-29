import { runScrapeTask } from "./runScrapeTask";
import { runDailyNiche } from "./runDailyNiche";
import { reconcileStuckTasks } from "./reconcileStuckTasks";
import {
  runEmailEnrichmentBatch,
  runScheduledEmailEnrichment,
} from "./runEmailEnrichmentBatch";

export const functions = [
  runScrapeTask,
  runDailyNiche,
  reconcileStuckTasks,
  runEmailEnrichmentBatch,
  runScheduledEmailEnrichment,
];
