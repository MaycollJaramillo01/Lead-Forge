import { executeScrapeTask } from "@/lib/tasks/runner";
import { inngest } from "../client";

// Raised from a hardcoded 2 now that daily coverage fans out to dozens of
// tasks (see runDailyNiche). Keep this below what the public Overpass
// endpoints can absorb until Fase 2 (self-hosted Overpass) lands — going much
// higher against shared fair-use instances just trades queue latency for a
// higher failure rate.
const CONCURRENCY = Math.max(1, Number(process.env.SCRAPE_TASK_CONCURRENCY ?? "6"));

export const runScrapeTask = inngest.createFunction(
  {
    id: "run-scrape-task",
    name: "Run scrape task",
    concurrency: { limit: CONCURRENCY },
    retries: 3,
  },
  { event: "scrape/task.requested" },
  async ({ event, step }) => {
    return step.run("discover-normalize-score-persist", () =>
      executeScrapeTask(event.data.taskId),
    );
  },
);
