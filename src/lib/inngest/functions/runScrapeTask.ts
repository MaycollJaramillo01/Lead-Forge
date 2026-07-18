import { executeScrapeTask } from "@/lib/tasks/runner";
import { inngest } from "../client";

export const runScrapeTask = inngest.createFunction(
  {
    id: "run-scrape-task",
    name: "Run scrape task",
    concurrency: { limit: 2 },
    retries: 3,
  },
  { event: "scrape/task.requested" },
  async ({ event, step }) => {
    return step.run("discover-normalize-score-persist", () =>
      executeScrapeTask(event.data.taskId),
    );
  },
);
