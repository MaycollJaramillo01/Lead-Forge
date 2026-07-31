import { runEmailEnrichmentBatch as processBatch } from "@/lib/email-enrichment/batch";
import { inngest } from "../client";

const SCHEDULED_BATCH_SIZE = Math.max(
  1,
  Math.min(500, Number(process.env.EMAIL_ENRICHMENT_DAILY_LIMIT ?? "67")),
);

export const runEmailEnrichmentBatch = inngest.createFunction(
  {
    id: "run-email-enrichment-batch",
    name: "Run email enrichment",
    concurrency: { limit: 1 },
    retries: 2,
  },
  [
    { event: "email/enrichment.batch.requested" },
    { cron: "15 5 * * *" },
  ],
  async ({ event, step }) => {
    const limit = event?.name === "email/enrichment.batch.requested"
      ? event.data.limit
      : SCHEDULED_BATCH_SIZE;

    return step.run("claim-enrich-verify-email-leads", () => processBatch(limit));
  },
);
