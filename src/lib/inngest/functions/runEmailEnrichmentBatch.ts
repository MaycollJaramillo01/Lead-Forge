import { runEmailEnrichmentBatch as processBatch } from "@/lib/email-enrichment/batch";
import { inngest } from "../client";

const SCHEDULED_BATCH_SIZE = Math.max(
  1,
  Math.min(500, Number(process.env.EMAIL_ENRICHMENT_DAILY_LIMIT ?? "67")),
);

export const runEmailEnrichmentBatch = inngest.createFunction(
  {
    id: "run-email-enrichment-batch",
    name: "Run email enrichment batch",
    concurrency: { limit: 1 },
    retries: 2,
  },
  { event: "email/enrichment.batch.requested" },
  async ({ event, step }) =>
    step.run("claim-enrich-verify-email-leads", () => processBatch(event.data.limit)),
);

export const runScheduledEmailEnrichment = inngest.createFunction(
  {
    id: "run-scheduled-email-enrichment",
    name: "Run scheduled email enrichment",
    concurrency: { limit: 1 },
    retries: 2,
  },
  { cron: "15 5 * * *" },
  async ({ step }) =>
    step.run("claim-enrich-verify-email-leads", () => processBatch(SCHEDULED_BATCH_SIZE)),
);
