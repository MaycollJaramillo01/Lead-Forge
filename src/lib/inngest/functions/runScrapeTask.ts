import { executeScrapeTask } from "@/lib/tasks/runner";
import { inngest } from "../client";

// Capped at 5: the Inngest plan's concurrency ceiling. Going over this makes
// the ENTIRE app fail to sync with Inngest Cloud (all-or-nothing validation),
// silently breaking every function including unrelated ones like the
// Smartlead export job — not just this one. Raise only alongside a plan
// upgrade, and re-sync (curl -X PUT https://<domain>/api/inngest) to confirm.
const CONCURRENCY = Math.max(1, Math.min(5, Number(process.env.SCRAPE_TASK_CONCURRENCY ?? "5")));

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
