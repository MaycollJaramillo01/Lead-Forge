import { beforeEach, describe, expect, it, vi } from "vitest";

const WS = "11111111-1111-4111-8111-111111111111";

const { sql, pushLeadsToSmartlead } = vi.hoisted(() => ({
  sql: vi.fn(),
  pushLeadsToSmartlead: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ getSql: () => sql }));
vi.mock("@/lib/smartlead", () => ({ pushLeadsToSmartlead }));

import { countSmartleadPending, findSmartleadPendingLeads, runSmartleadSyncBatch } from "@/lib/smartlead-sync";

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
  pain_signals: ["Sin sitio web"],
};

describe("runSmartleadSyncBatch", () => {
  beforeEach(() => {
    sql.mockReset();
    pushLeadsToSmartlead.mockReset();
  });

  it("exports existing scraped fields without running contact or website enrichment", async () => {
    sql.mockResolvedValueOnce([pendingRow]);
    pushLeadsToSmartlead.mockResolvedValueOnce({
      ok: true,
      status: 200,
      processedIds: ["221400"],
      response: { ok: true },
    });
    sql.mockResolvedValueOnce([{ id: "221400" }]);

    const summary = await runSmartleadSyncBatch({ campaignId: "3742871", workspaceId: WS, limit: 200 });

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
          painSignal: "Sin sitio web",
        },
      ],
    });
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

  // Un 200 parcial confirma unos leads y otros no: solo se marcan los
  // confirmados, el resto sigue pendiente para el próximo run.
  it("marks only the ids Smartlead confirmed on a partial batch", async () => {
    sql.mockResolvedValueOnce([pendingRow, { ...pendingRow, id: "221401" }]);
    pushLeadsToSmartlead.mockResolvedValueOnce({
      ok: false,
      status: 200,
      processedIds: ["221400"],
      error: "Smartlead rechazó 1 lead(s) del lote",
      response: { invalid_emails: ["owner@example.com"] },
    });
    sql.mockResolvedValueOnce([{ id: "221400" }]);

    const summary = await runSmartleadSyncBatch({ campaignId: "3742871", workspaceId: WS, limit: 200 });

    expect(summary.processed).toBe(1);
    expect(summary.syncResult.ok).toBe(false);
    const updateQuery = (sql.mock.calls[1]?.[0] as TemplateStringsArray).join(" ");
    expect(updateQuery).toContain("synced_to_smartlead = true");
    // markSmartleadSynced ya no reescribe datos de negocio.
    expect(updateQuery).not.toContain("pain_score");
    expect(updateQuery).not.toContain("recommended_service");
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

    const summary = await runSmartleadSyncBatch({ campaignId: "3742871", workspaceId: WS, limit: 200 });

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

    const summary = await runSmartleadSyncBatch({ campaignId: "3742871", workspaceId: WS, limit: 200 });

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
    expect(sql).toHaveBeenCalledTimes(1);
  });

  it("defensively skips only a selected row whose stored email is empty", async () => {
    sql.mockResolvedValueOnce([
      pendingRow,
      { ...pendingRow, id: "221401", email: "" },
    ]);
    pushLeadsToSmartlead.mockResolvedValueOnce({
      ok: true,
      status: 200,
      processedIds: ["221400"],
      response: { ok: true },
    });
    sql.mockResolvedValueOnce([{ id: "221400" }]);

    const summary = await runSmartleadSyncBatch({ campaignId: "3742871", workspaceId: WS, limit: 200 });

    expect(pushLeadsToSmartlead).toHaveBeenCalledWith({
      campaignId: "3742871",
      leads: [expect.objectContaining({ id: "221400" })],
    });
    expect(summary).toMatchObject({
      selected: 2,
      enriched: 1,
      enrichmentFailed: 1,
      processed: 1,
      enrichmentErrors: [{
        id: "221401",
        error: "El lead scrapeado no tiene un email utilizable",
      }],
    });
  });

  it("exports nothing when every selected row lacks a stored email", async () => {
    sql.mockResolvedValueOnce([{ ...pendingRow, email: "" }]);

    const summary = await runSmartleadSyncBatch({ campaignId: "3742871", workspaceId: WS, limit: 200 });

    expect(pushLeadsToSmartlead).not.toHaveBeenCalled();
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

  it("does not export a scraped lead when its stored email is unusable", async () => {
    sql.mockResolvedValueOnce([{ ...pendingRow, email: "" }]);

    const summary = await runSmartleadSyncBatch({ campaignId: "3742871", workspaceId: WS, limit: 200 });

    expect(pushLeadsToSmartlead).not.toHaveBeenCalled();
    expect(summary).toMatchObject({
      selected: 1,
      enriched: 0,
      enrichmentFailed: 1,
      processed: 0,
      status: 422,
      enrichmentErrors: [{
        id: "221400",
        error: "El lead scrapeado no tiene un email utilizable",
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

    const count = await countSmartleadPending(WS);

    expect(count).toBe(362);
    expect(sql).toHaveBeenCalledTimes(1);
    const query = (sql.mock.calls[0]?.[0] as TemplateStringsArray).join(" ");
    expect(query).toContain("l.owner_email");
    expect(query).toContain("l.email");
    expect(query).toContain("l.enrichment_status = 'completed'");
    expect(query).toContain("l.enriched_at");
    expect(query).toContain("l.pain_score");
    expect(query).toContain("l.recommended_service");
    expect(query).not.toContain("l.website");
  });

  it("filters by language and pain patterns when a segmentId is provided", async () => {
    sql.mockResolvedValueOnce([{ c: 12 }]);

    const count = await countSmartleadPending(WS, "us-web-lenta-es");

    expect(count).toBe(12);
    expect(sql).toHaveBeenCalledTimes(1);
    const [query, params] = sql.mock.calls[0] as [string, unknown[]];
    expect(query).toContain("jsonb_array_elements_text");
    expect(query).toContain("ILIKE ANY");
    expect(query).toContain("señal pública");
    expect(params).toEqual([WS, ["Web lenta%", "Web muy lenta%"]]);
  });
});

describe("findSmartleadPendingLeads with segment", () => {
  beforeEach(() => {
    sql.mockReset();
  });

  it("passes workspace, pain patterns and limit, and maps painSignal for the segment", async () => {
    sql.mockResolvedValueOnce([{
      ...pendingRow,
      pain_signals: ["Sin SSL", "Web lenta (40/100)"],
    }]);

    const leads = await findSmartleadPendingLeads(50, WS, "us-web-lenta-en");

    expect(sql).toHaveBeenCalledTimes(1);
    const [query, params] = sql.mock.calls[0] as [string, unknown[]];
    expect(query).toContain("NOT");
    expect(query).toContain("jsonb_array_elements_text");
    expect(params).toEqual([WS, ["Web lenta%", "Web muy lenta%"], 50]);
    expect(leads).toEqual([
      expect.objectContaining({
        id: "221400",
        painSignals: ["Sin SSL", "Web lenta (40/100)"],
        painSignal: "Web lenta (40/100)",
      }),
    ]);
  });
});
