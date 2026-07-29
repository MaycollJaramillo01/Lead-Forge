import { runSmartleadSyncBatch } from "@/lib/smartlead-sync";
import { inngest } from "../client";

export const runSmartleadSync = inngest.createFunction(
  {
    id: "run-smartlead-sync",
    name: "Run Smartlead sync",
    concurrency: { limit: 1 },
    retries: 2,
  },
  { event: "smartlead/sync.requested" },
  async ({ event, step }) =>
    step.run("export-leads-to-smartlead", () =>
      runSmartleadSyncBatch({
        campaignId: event.data.campaignId,
        limit: event.data.limit,
      }),
    ),
);
