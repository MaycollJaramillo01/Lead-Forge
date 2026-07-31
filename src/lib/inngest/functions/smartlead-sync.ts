import {
  enrichSmartleadLeads,
  findSmartleadPendingLeads,
  SMARTLEAD_ENRICHMENT_CHUNK_SIZE,
  syncEnrichedSmartleadLeads,
  type PendingSmartleadLead,
  type SmartleadEnrichmentFailure,
} from "@/lib/smartlead-sync";
import {
  completeSmartleadRun,
  markSmartleadRunSending,
  setSmartleadEnrichmentProgress,
  startSmartleadRun,
} from "@/lib/smartlead-runs";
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
    const runId = typeof event.data.runId === "string" ? event.data.runId : null;
    const pending = await step.run("select-smartlead-leads", () =>
      findSmartleadPendingLeads(event.data.limit),
    );
    if (runId) {
      await step.run("start-smartlead-run", () =>
        startSmartleadRun(runId, pending.length),
      );
    }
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

      const processedThrough = index + chunk.length;
      const shouldReport = processedThrough === pending.length
        || processedThrough % (SMARTLEAD_ENRICHMENT_CHUNK_SIZE * 5) === 0;
      if (runId && shouldReport) {
        await step.run(`report-smartlead-progress-${index}`, () =>
          setSmartleadEnrichmentProgress(
            runId,
            enrichedLeads.length,
            enrichmentErrors.length,
          ),
        );
      }
    }

    if (runId) {
      await step.run("mark-smartlead-run-sending", () =>
        markSmartleadRunSending(runId),
      );
    }

    const summary = await step.run("export-enriched-leads-to-smartlead", () =>
      syncEnrichedSmartleadLeads({
        campaignId: event.data.campaignId,
        selected: pending.length,
        leads: enrichedLeads,
        enrichmentErrors,
      }),
    );

    if (runId) {
      await step.run("complete-smartlead-run", () =>
        completeSmartleadRun({
          runId,
          sentCount: summary.processed,
          enrichmentFailedCount: summary.enrichmentFailed,
          syncOk: summary.syncResult.ok,
          error: summary.syncResult.ok ? null : summary.syncResult.error,
        }),
      );
    }

    return summary;
  },
);
