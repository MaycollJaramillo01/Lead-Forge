import { beforeEach, describe, expect, it, vi } from "vitest";

const { sql, pushLeadsToSmartlead, updateExistingLeadsInSmartlead } = vi.hoisted(() => ({
  sql: vi.fn(),
  pushLeadsToSmartlead: vi.fn(),
  updateExistingLeadsInSmartlead: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ getSql: () => sql }));
vi.mock("@/lib/smartlead", () => ({ pushLeadsToSmartlead, updateExistingLeadsInSmartlead }));

import { countSmartleadPending, runSmartleadSyncBatch } from "@/lib/smartlead-sync";

const pendingRow = {
  id: "221400",
  email: "owner@example.com",
  owner_name: "Jane Doe",
  company_name: "Acme Roofing",
  website: "https://acme.example",
  phone: "+19726274828",
  city: "Plano",
  region: "TX",
  postal_code: "75093",
  country: "US",
  linkedin: "https://linkedin.com/company/acme-roofing",
  pain_score: 75,
  recommended_service: "email",
  already_synced: false,
};

describe("runSmartleadSyncBatch", () => {
  beforeEach(() => {
    sql.mockReset();
    pushLeadsToSmartlead.mockReset();
    updateExistingLeadsInSmartlead.mockReset();
  });

  it("marks only the leads Smartlead accepted as synced", async () => {
    sql.mockResolvedValueOnce([pendingRow]);
    pushLeadsToSmartlead.mockResolvedValueOnce({
      ok: true,
      status: 200,
      processedIds: ["221400"],
      response: { ok: true },
    });
    sql.mockResolvedValueOnce([{ id: "221400" }]);

    const summary = await runSmartleadSyncBatch({ campaignId: "3742871", limit: 200 });

    expect(pushLeadsToSmartlead).toHaveBeenCalledWith({
      campaignId: "3742871",
      leads: [
        {
          id: "221400",
          email: "owner@example.com",
          ownerName: "Jane Doe",
          companyName: "Acme Roofing",
          website: "https://acme.example",
          phone: "+19726274828",
          city: "Plano",
          region: "TX",
          postalCode: "75093",
          country: "US",
          linkedin: "https://linkedin.com/company/acme-roofing",
          painScore: 75,
          recommendedService: "email",
        },
      ],
    });
    expect(summary).toEqual({
      selected: 1,
      processed: 1,
      status: 200,
      syncResult: {
        ok: true,
        status: 200,
        processedIds: ["221400"],
        response: { ok: true },
      },
    });
    expect(sql).toHaveBeenCalledTimes(2);
  });

  it("repairs a previously synced lead using score fallbacks", async () => {
    sql.mockResolvedValueOnce([{
      ...pendingRow,
      pain_score: 100,
      recommended_service: "ads",
      already_synced: true,
    }]);
    updateExistingLeadsInSmartlead.mockResolvedValueOnce({
      ok: true,
      status: 200,
      processedIds: ["221400"],
      response: { updated: 1 },
    });
    sql.mockResolvedValueOnce([{ id: "221400" }]);

    const summary = await runSmartleadSyncBatch({ campaignId: "3742871", limit: 200 });

    expect(pushLeadsToSmartlead).not.toHaveBeenCalled();
    expect(updateExistingLeadsInSmartlead).toHaveBeenCalledWith({
      campaignId: "3742871",
      leads: [expect.objectContaining({
        id: "221400",
        painScore: 100,
        recommendedService: "ads",
      })],
    });
    expect(summary.processed).toBe(1);
  });

  it("leaves leads unsynced and skips the UPDATE when Smartlead rejects the request", async () => {
    sql.mockResolvedValueOnce([pendingRow]);
    pushLeadsToSmartlead.mockResolvedValueOnce({
      ok: false,
      status: 401,
      processedIds: [],
      error: "Smartlead request failed with HTTP 401",
      response: { message: "Invalid API Key" },
    });

    const summary = await runSmartleadSyncBatch({ campaignId: "3742871", limit: 200 });

    expect(summary.processed).toBe(0);
    expect(summary.status).toBe(401);
    expect(summary.syncResult.ok).toBe(false);
    expect(sql).toHaveBeenCalledTimes(1);
  });

  it("skips the Smartlead call entirely when there is nothing pending", async () => {
    sql.mockResolvedValueOnce([]);
    pushLeadsToSmartlead.mockResolvedValueOnce({
      ok: true,
      status: 200,
      processedIds: [],
      response: { accepted: true, reason: "empty_batch" },
    });

    const summary = await runSmartleadSyncBatch({ campaignId: "3742871", limit: 200 });

    expect(summary).toEqual({ selected: 0, processed: 0, status: 200, syncResult: expect.any(Object) });
    expect(pushLeadsToSmartlead).toHaveBeenCalledWith({ campaignId: "3742871", leads: [] });
    expect(sql).toHaveBeenCalledTimes(1);
  });
});

describe("countSmartleadPending", () => {
  beforeEach(() => {
    sql.mockReset();
  });

  it("returns the pending count from the query", async () => {
    sql.mockResolvedValueOnce([{ c: 362 }]);

    const count = await countSmartleadPending();

    expect(count).toBe(362);
    expect(sql).toHaveBeenCalledTimes(1);
  });
});
