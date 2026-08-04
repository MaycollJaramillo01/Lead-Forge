import { runEmailEnrichmentBatch as processBatch } from "@/lib/email-enrichment/batch";
import { listWorkspaces } from "@/lib/workspaces";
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
    const workspaces = await step.run("select-workspaces", listWorkspaces);
    const targets = requested
      ? workspaces.filter((workspace) => workspace.id === requested)
      : workspaces;
    if (!targets.length) return { workspaces: [] };

    // El lote se reparte, no se multiplica: Hunter tiene presupuesto mensual y
    // dar `limit` a cada subcuenta multiplicaria el gasto por su cantidad.
    const share = Math.max(1, Math.floor(limit / targets.length));

    const results = [];
    for (const workspace of targets) {
      const summary = await step.run(`enrich-emails-${workspace.id}`, () =>
        processBatch(share, workspace.id),
      );
      results.push({ workspaceId: workspace.id, workspace: workspace.name, ...summary });
      if (summary.budgetExhausted) break;
    }
    return { share, workspaces: results };
  },
);
