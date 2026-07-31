import {
  enrichSmartleadLeads,
  findSmartleadPendingLeads,
  SMARTLEAD_ENRICHMENT_CHUNK_SIZE,
  syncEnrichedSmartleadLeads,
  type PendingSmartleadLead,
  type SmartleadEnrichmentFailure,
} from "@/lib/smartlead-sync";
import { inngest } from "../client";

export const runSmartleadSync = inngest.createFunction(
  {
    id: "run-smartlead-sync",
    name: "Run Smartlead sync",
    concurrency: { limit: 1 },
    retries: 2,
  },
  { event: "smartlead/sync.requested" },
  async ({ event, step }) => {
    const pending = await step.run("select-smartlead-leads", () =>
      findSmartleadPendingLeads(event.data.limit),
    );
    const enrichedLeads: PendingSmartleadLead[] = [];
    const enrichmentErrors: SmartleadEnrichmentFailure[] = [];

    // Each chunk is a durable step. A slow PageSpeed/Hunter request cannot make
    // the entire export exceed one serverless invocation's execution window.
    for (let index = 0; index < pending.length; index += SMARTLEAD_ENRICHMENT_CHUNK_SIZE) {
      const chunk = pending.slice(index, index + SMARTLEAD_ENRICHMENT_CHUNK_SIZE);
      const result = await step.run(`enrich-smartlead-leads-${index}`, () =>
        enrichSmartleadLeads(chunk),
      );
      enrichedLeads.push(...result.leads);
      enrichmentErrors.push(...result.failures);
    }

    return step.run("export-enriched-leads-to-smartlead", () =>
      syncEnrichedSmartleadLeads({
        campaignId: event.data.campaignId,
        selected: pending.length,
        leads: enrichedLeads,
        enrichmentErrors,
      }),
    );
  },
);
