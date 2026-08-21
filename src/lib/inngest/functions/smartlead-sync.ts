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
  findSmartleadWorkspaces,
  SMARTLEAD_AUTO_ENRICH_BATCH_SIZE,
  SMARTLEAD_AUTO_ENRICH_CHUNK_SIZE,
  SMARTLEAD_AUTO_ENRICH_CRON,
  SMARTLEAD_READY_TARGET,
} from "@/lib/smartlead-readiness";
import { isSmartleadSegmentId } from "@/lib/smartlead-segments";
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
      // El abastecimiento corre por subcuenta: el inventario de una no puede
      // contar para la meta de otra, ni gastarle enriquecimiento.
      const workspaces = await step.run("select-smartlead-workspaces", findSmartleadWorkspaces);
      const perWorkspace = [];

      for (const workspace of workspaces) {
        const readyBefore = await step.run(
          `count-ready-${workspace.id}`,
          () => countSmartleadReadyLeads(workspace.id),
        );
        const requested = Math.min(
          SMARTLEAD_AUTO_ENRICH_BATCH_SIZE,
          Math.max(0, SMARTLEAD_READY_TARGET - readyBefore),
        );

        if (requested === 0) {
          perWorkspace.push({
            workspaceId: workspace.id,
            workspace: workspace.name,
            readyBefore,
            readyAfter: readyBefore,
            selected: 0,
            processed: 0,
            failed: 0,
            errors: [],
          });
          continue;
        }

        const candidateIds = await step.run(
          `select-candidates-${workspace.id}`,
          () => findSmartleadEnrichmentCandidates(requested, workspace.id),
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
            `auto-enrich-${workspace.id}-${index}-${chunk[0]}`,
            () => enrichSmartleadReadinessChunk(chunk, workspace.id),
          );
          processed += result.processed;
          failed += result.failed;
          errors.push(...result.errors);
        }

        const readyAfter = await step.run(
          `count-ready-after-${workspace.id}`,
          () => countSmartleadReadyLeads(workspace.id),
        );
        perWorkspace.push({
          workspaceId: workspace.id,
          workspace: workspace.name,
          readyBefore,
          readyAfter,
          selected: candidateIds.length,
          processed,
          failed,
          errors,
        });
      }

      const summary = {
        mode: "automatic-enrichment",
        target: SMARTLEAD_READY_TARGET,
        workspaces: perWorkspace,
        processed: perWorkspace.reduce((total, w) => total + w.processed, 0),
        failed: perWorkspace.reduce((total, w) => total + w.failed, 0),
      };
      console.info("[smartlead-readiness] automatic replenishment finished", summary);
      return summary;
    }

    const runId = typeof event.data.runId === "string" ? event.data.runId : null;
    // La subcuenta viaja en el evento: sin ella el envio tomaria leads de
    // cualquier cliente y los mandaria a la campana de otro.
    const workspaceId = typeof event.data.workspaceId === "string" ? event.data.workspaceId : null;
    if (!workspaceId) throw new Error("smartlead/sync.requested sin workspaceId");
    const segmentIdRaw = typeof event.data.segmentId === "string" ? event.data.segmentId : "";
    if (!isSmartleadSegmentId(segmentIdRaw)) {
      throw new Error("smartlead/sync.requested sin segmentId válido");
    }
    const segmentId = segmentIdRaw;
    const pending = await step.run("select-smartlead-leads", () =>
      findSmartleadPendingLeads(event.data.limit, workspaceId, segmentId),
    );
    console.info("[smartlead-sync] selected leads", {
      runId,
      segmentId,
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
        workspaceId,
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
