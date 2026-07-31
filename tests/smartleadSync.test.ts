import { beforeEach, describe, expect, it, vi } from "vitest";

const { sql, enrichLeadById, pushLeadsToSmartlead, updateExistingLeadsInSmartlead } = vi.hoisted(() => ({
  sql: vi.fn(),
  enrichLeadById: vi.fn(),
  pushLeadsToSmartlead: vi.fn(),
  updateExistingLeadsInSmartlead: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ getSql: () => sql }));
vi.mock("@/lib/lead-enrichment", () => ({ enrichLeadById }));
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

function enrichedLead(overrides: Record<string, unknown> = {}) {
  return {
    id: "221400",
    name: "Acme Roofing",
    website: "https://acme.example",
    page_speed_issues: [],
    tech_stack: [],
    social_profiles: { linkedin: "https://linkedin.com/company/acme-roofing" },
    pain_score: 75,
    pain_signals: ["Web lenta"],
    recommended_service: "email",
    priority: "high",
    enriched_at: new Date("2026-07-31T12:00:00.000Z"),
    enrichment_status: "completed",
    ...overrides,
  };
}

describe("runSmartleadSyncBatch", () => {
  beforeEach(() => {
    sql.mockReset();
    enrichLeadById.mockReset();
    pushLeadsToSmartlead.mockReset();
    updateExistingLeadsInSmartlead.mockReset();
    enrichLeadById.mockResolvedValue(enrichedLead());
  });

  it("enriches leads and exports the improved contact and audit fields", async () => {
    sql.mockResolvedValueOnce([{ ...pendingRow, email: "" }]);
    enrichLeadById.mockResolvedValueOnce(enrichedLead({
      owner_email: "jane.owner@acme.example",
      owner_name: "Jane Owner",
      website: "https://www.acme.example",
      social_profiles: { linkedin: "https://linkedin.com/in/jane-owner" },
      pain_score: 91,
      recommended_service: "Optimización de velocidad web",
    }));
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
          email: "jane.owner@acme.example",
          ownerName: "Jane Owner",
          companyName: "Acme Roofing",
          website: "https://www.acme.example",
          phone: "+19726274828",
          city: "Plano",
          region: "TX",
          postalCode: "75093",
          country: "US",
          linkedin: "https://linkedin.com/in/jane-owner",
          painScore: 91,
          recommendedService: "Optimización de velocidad web",
        },
      ],
    });
    expect(enrichLeadById).toHaveBeenCalledWith("221400", false);
    expect(summary).toEqual({
      selected: 1,
      enriched: 1,
      enrichmentFailed: 0,
      enrichmentErrors: [],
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
    enrichLeadById.mockResolvedValueOnce(enrichedLead({
      pain_score: 100,
      recommended_service: "ads",
    }));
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

    expect(summary).toEqual({
      selected: 0,
      enriched: 0,
      enrichmentFailed: 0,
      enrichmentErrors: [],
      processed: 0,
      status: 200,
      syncResult: expect.any(Object),
    });
    expect(pushLeadsToSmartlead).toHaveBeenCalledWith({ campaignId: "3742871", leads: [] });
    expect(enrichLeadById).not.toHaveBeenCalled();
    expect(sql).toHaveBeenCalledTimes(1);
  });

  it("skips only the lead whose enrichment failed and exports the rest", async () => {
    sql.mockResolvedValueOnce([
      pendingRow,
      { ...pendingRow, id: "221401", email: "second@example.com" },
    ]);
    enrichLeadById
      .mockResolvedValueOnce(enrichedLead())
      .mockRejectedValueOnce(new Error("Hunter rate limit reached"));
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
      leads: [expect.objectContaining({ id: "221400" })],
    });
    expect(summary).toMatchObject({
      selected: 2,
      enriched: 1,
      enrichmentFailed: 1,
      processed: 1,
      enrichmentErrors: [{ id: "221401", error: "Hunter rate limit reached" }],
    });
  });

  it("exports nothing when every selected lead fails enrichment", async () => {
    sql.mockResolvedValueOnce([pendingRow]);
    enrichLeadById.mockRejectedValueOnce(new Error("PageSpeed unavailable"));

    const summary = await runSmartleadSyncBatch({ campaignId: "3742871", limit: 200 });

    expect(pushLeadsToSmartlead).not.toHaveBeenCalled();
    expect(updateExistingLeadsInSmartlead).not.toHaveBeenCalled();
    expect(summary).toMatchObject({
      selected: 1,
      enriched: 0,
      enrichmentFailed: 1,
      processed: 0,
      status: 422,
      syncResult: {
        ok: false,
        processedIds: [],
      },
    });
    expect(sql).toHaveBeenCalledTimes(1);
  });

  it("does not export an enriched lead when no usable email was found", async () => {
    sql.mockResolvedValueOnce([{ ...pendingRow, email: "" }]);
    enrichLeadById.mockResolvedValueOnce(enrichedLead({ owner_email: undefined }));

    const summary = await runSmartleadSyncBatch({ campaignId: "3742871", limit: 200 });

    expect(pushLeadsToSmartlead).not.toHaveBeenCalled();
    expect(summary).toMatchObject({
      selected: 1,
      enriched: 0,
      enrichmentFailed: 1,
      processed: 0,
      status: 422,
      enrichmentErrors: [{
        id: "221400",
        error: "El enriquecimiento no encontró un email utilizable",
      }],
    });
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
