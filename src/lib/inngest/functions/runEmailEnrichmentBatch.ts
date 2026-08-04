import { listWorkspaceShares, splitHunterShares } from "@/lib/budget/hunter";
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

    // Un evento puede apuntar a una sola subcuenta; el cron recorre todas.
    const requested = event?.name === "email/enrichment.batch.requested"
      ? typeof event.data.workspaceId === "string" ? event.data.workspaceId : null
      : null;
    const workspaces = await step.run("select-workspaces", listWorkspaceShares);
    const targets = requested
      ? workspaces.filter((workspace) => workspace.id === requested)
      : workspaces;
    if (!targets.length) return { workspaces: [] };

    // El lote se reparte por la tajada de cada subcuenta, la misma regla que
    // limita su cuota mensual de Hunter. Con reparto parejo, una subcuenta al
    // 30% recibia trabajo que su presupuesto iba a rechazar igual.
    const allocations = splitHunterShares(targets, limit);

    // budgetExhausted es de la subcuenta que lo reporta, no de la agencia: cada
    // una tiene su tope, asi que agotar una no debe frenar a las demas.
    const results = [];
    for (const allocation of allocations) {
      if (allocation.cap < 1) {
        results.push({
          workspaceId: allocation.id,
          workspace: allocation.name,
          share: allocation.share,
          skipped: "share_too_small",
        });
        continue;
      }
      const summary = await step.run(`enrich-emails-${allocation.id}`, () =>
        processBatch(allocation.cap, allocation.id),
      );
      results.push({
        workspaceId: allocation.id,
        workspace: allocation.name,
        share: allocation.share,
        allocated: allocation.cap,
        ...summary,
      });
    }
    return { limit, workspaces: results };
  },
);
