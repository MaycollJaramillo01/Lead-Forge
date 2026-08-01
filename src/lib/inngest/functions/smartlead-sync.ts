import {
  findSmartleadPendingLeads,
  syncEnrichedSmartleadLeads,
  validateSmartleadReadyLeads,
} from "@/lib/smartlead-sync";
import {
  completeSmartleadRun,
  startSmartleadRun,
} from "@/lib/smartlead-runs";
import {
  countSmartleadReadyLeads,
  enrichSmartleadReadinessChunk,
  findSmartleadEnrichmentCandidates,
  SMARTLEAD_AUTO_ENRICH_BATCH_SIZE,
  SMARTLEAD_AUTO_ENRICH_CHUNK_SIZE,
  SMARTLEAD_AUTO_ENRICH_CRON,
  SMARTLEAD_READY_TARGET,
} from "@/lib/smartlead-readiness";
import { inngest } from "../client";

export const runSmartleadSync = inngest.createFunction(
  {
    id: "run-smartlead-sync",
    name: "Run Smartlead sync",
    concurrency: { limit: 1 },
    retries: 2,
  },
  [
    { event: "smartlead/sync.requested" },
    { cron: SMARTLEAD_AUTO_ENRICH_CRON },
  ],
  async ({ event, step }) => {
    if (event.name !== "smartlead/sync.requested") {
      const readyBefore = await step.run(
        "count-smartlead-ready-inventory",
        countSmartleadReadyLeads,
      );
      const requested = Math.min(
        SMARTLEAD_AUTO_ENRICH_BATCH_SIZE,
        Math.max(0, SMARTLEAD_READY_TARGET - readyBefore),
      );

      if (requested === 0) {
        return {
          mode: "automatic-enrichment",
          target: SMARTLEAD_READY_TARGET,
          readyBefore,
          readyAfter: readyBefore,
          selected: 0,
          processed: 0,
          failed: 0,
          errors: [],
        };
      }

      const candidateIds = await step.run(
        "select-smartlead-enrichment-candidates",
        () => findSmartleadEnrichmentCandidates(requested),
      );
      let processed = 0;
      let failed = 0;
      const errors: Array<{ id: string; error: string }> = [];

      for (
        let index = 0;
        index < candidateIds.length;
        index += SMARTLEAD_AUTO_ENRICH_CHUNK_SIZE
      ) {
        const chunk = candidateIds.slice(
          index,
          index + SMARTLEAD_AUTO_ENRICH_CHUNK_SIZE,
        );
        const result = await step.run(
          `auto-enrich-smartlead-${index}-${chunk[0]}`,
          () => enrichSmartleadReadinessChunk(chunk),
        );
        processed += result.processed;
        failed += result.failed;
        errors.push(...result.errors);
      }

      const readyAfter = await step.run(
        "count-smartlead-ready-inventory-after",
        countSmartleadReadyLeads,
      );
      const summary = {
        mode: "automatic-enrichment",
        target: SMARTLEAD_READY_TARGET,
        readyBefore,
        readyAfter,
        selected: candidateIds.length,
        processed,
        failed,
        errors,
      };
      console.info("[smartlead-readiness] automatic replenishment finished", summary);
      return summary;
    }

    const runId = typeof event.data.runId === "string" ? event.data.runId : null;
    const pending = await step.run("select-smartlead-leads", () =>
      findSmartleadPendingLeads(event.data.limit),
    );
    console.info("[smartlead-sync] selected leads", {
      runId,
      requested: event.data.limit,
      selected: pending.length,
    });
    const validation = await step.run("validate-smartlead-ready-leads", () =>
      validateSmartleadReadyLeads(pending),
    );

    console.info("[smartlead-sync] ready inventory validated", {
      runId,
      selected: pending.length,
      ready: validation.leads.length,
      rejected: validation.failures.length,
    });

    if (runId) {
      await step.run("start-smartlead-run", () =>
        startSmartleadRun(
          runId,
          pending.length,
          validation.leads.length,
          validation.failures.length,
        ),
      );
    }

    const summary = await step.run("export-ready-leads-to-smartlead", () =>
      syncEnrichedSmartleadLeads({
        campaignId: event.data.campaignId,
        selected: pending.length,
        leads: validation.leads,
        enrichmentErrors: validation.failures,
      }),
    );
    console.info("[smartlead-sync] export finished", {
      runId,
      status: summary.status,
      sent: summary.processed,
      enrichmentFailed: summary.enrichmentFailed,
      ok: summary.syncResult.ok,
    });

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
