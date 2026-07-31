import { describe, expect, it } from "vitest";
import { functions } from "@/lib/inngest/functions";
import { runEmailEnrichmentBatch } from "@/lib/inngest/functions/runEmailEnrichmentBatch";

describe("Inngest function registration", () => {
  it("stays within the five-function plan limit and includes Smartlead", () => {
    expect(functions).toHaveLength(5);
    expect(functions.map((fn) => fn.id())).toContain("run-smartlead-sync");
  });

  it("keeps manual and scheduled email enrichment on one function", () => {
    const { triggers } = (runEmailEnrichmentBatch as unknown as {
      opts: { triggers: Array<{ event?: string; cron?: string }> };
    }).opts;

    expect(triggers).toEqual([
      { event: "email/enrichment.batch.requested" },
      { cron: "15 5 * * *" },
    ]);
  });
});
