import { beforeEach, describe, expect, it, vi } from "vitest";

const { sql, enrichLeadById } = vi.hoisted(() => ({
  sql: vi.fn(),
  enrichLeadById: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ getSql: () => sql }));
vi.mock("@/lib/lead-enrichment", () => ({ enrichLeadById }));

import {
  countSmartleadReadyLeads,
  enrichSmartleadReadinessChunk,
  findSmartleadEnrichmentCandidates,
} from "@/lib/smartlead-readiness";

const WS = "11111111-1111-4111-8111-111111111111";

describe("automatic Smartlead readiness inventory", () => {
  beforeEach(() => {
    sql.mockReset();
    enrichLeadById.mockReset();
  });

  it("counts only fresh, complete and unsynced leads", async () => {
    sql.mockResolvedValueOnce([{ count: 486 }]);

    await expect(countSmartleadReadyLeads(WS)).resolves.toBe(486);

    const query = (sql.mock.calls[0]?.[0] as TemplateStringsArray).join(" ");
    expect(query).toContain("synced_to_smartlead");
    expect(query).toContain("enrichment_status = 'completed'");
    expect(query).toContain("INTERVAL '7 days'");
    expect(query).toContain("recommended_service");
  });

  it("cuenta solo el inventario de la subcuenta pedida", async () => {
    sql.mockResolvedValueOnce([{ count: 3 }]);
    await countSmartleadReadyLeads(WS);

    expect((sql.mock.calls[0]?.[0] as TemplateStringsArray).join(" ")).toContain("workspace_id");
    expect(sql.mock.calls[0]).toContain(WS);
  });

  it("selects bounded retryable candidates and backs off recent failures", async () => {
    sql.mockResolvedValueOnce([{ id: "101" }, { id: "202" }]);

    await expect(findSmartleadEnrichmentCandidates(20, WS)).resolves.toEqual(["101", "202"]);

    const query = (sql.mock.calls[0]?.[0] as TemplateStringsArray).join(" ");
    expect(query).toContain("INTERVAL '20 minutes'");
    expect(query).toContain("INTERVAL '6 hours'");
    expect(query).toContain("workspace_id");
    expect(sql.mock.calls[0]).toContain(WS);
    expect(sql.mock.calls[0]).toContain(20);
  });

  it("enriches a small chunk and reports individual failures", async () => {
    enrichLeadById
      .mockResolvedValueOnce({ id: "101" })
      .mockRejectedValueOnce(new Error("Hunter quota exhausted"));

    await expect(enrichSmartleadReadinessChunk(["101", "202"], WS)).resolves.toEqual({
      processed: 1,
      failed: 1,
      errors: [{ id: "202", error: "Hunter quota exhausted" }],
    });
    // La subcuenta debe viajar hasta el enriquecimiento: sin esto, el cron de
    // una subcuenta enriquece leads de otra.
    expect(enrichLeadById).toHaveBeenNthCalledWith(1, "101", false, WS);
    expect(enrichLeadById).toHaveBeenNthCalledWith(2, "202", false, WS);
  });
});
