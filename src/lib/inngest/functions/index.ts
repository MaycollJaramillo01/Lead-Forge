import { runScrapeTask } from "./runScrapeTask";
import { runDailyNiche } from "./runDailyNiche";
import { reconcileStuckTasks } from "./reconcileStuckTasks";

export const functions = [runScrapeTask, runDailyNiche, reconcileStuckTasks];
