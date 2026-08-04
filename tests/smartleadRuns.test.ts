import { beforeEach, describe, expect, it, vi } from "vitest";

const { sql } = vi.hoisted(() => ({ sql: vi.fn() }));

vi.mock("@/lib/db", () => ({ getSql: () => sql }));

import {
  createSmartleadSyncRun,
  getSmartleadQueueState,
  SmartleadQueueCapacityError,
} from "@/lib/smartlead-runs";

const WS = "11111111-1111-4111-8111-111111111111";

describe("Smartlead queue tracking", () => {
  beforeEach(() => {
    sql.mockReset();
  });

  it("reports active runs, queued leads and remaining capacity", async () => {
    sql
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ active_runs: 1, queued_leads: 175, ready_leads: 500 }]);

    await expect(getSmartleadQueueState(WS)).resolves.toEqual({
      activeRuns: 1,
      queuedLeads: 175,
      readyLeads: 500,
      maxActiveRuns: 2,
      maxQueuedLeads: 400,
      availableLeads: 225,
      blocked: false,
      reason: null,
    });
  });

  it("blocks a new run when its requested volume exceeds queue capacity", async () => {
    sql
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ locked_at: "2026-07-31T12:00:00.000Z" }])
      .mockResolvedValueOnce([{ active_runs: 1, queued_leads: 300, ready_leads: 500 }])
      .mockResolvedValueOnce([]);

    await expect(createSmartleadSyncRun({
      campaignId: "3742871",
      requestedBy: "47b21cea-6130-4124-8a95-207ace84477c",
      workspaceId: WS,
      requestedCount: 200,
    })).rejects.toBeInstanceOf(SmartleadQueueCapacityError);
    expect(sql).toHaveBeenCalledTimes(4);
  });

  it("creates a tracked run and returns the capacity after reserving the batch", async () => {
    sql
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ locked_at: "2026-07-31T12:00:00.000Z" }])
      .mockResolvedValueOnce([{ active_runs: 0, queued_leads: 0, ready_leads: 500 }])
      .mockResolvedValueOnce([{
        id: "run-1",
        campaign_id: "3742871",
        campaign_name: "Prueba",
        requested_count: 200,
        selected_count: 0,
        enriched_count: 0,
        enrichment_failed_count: 0,
        sent_count: 0,
        status: "queued",
        error: null,
        created_at: "2026-07-31T12:00:00.000Z",
        started_at: null,
        completed_at: null,
      }])
      .mockResolvedValueOnce([]);

    const result = await createSmartleadSyncRun({
      campaignId: "3742871",
      campaignName: "Prueba",
      requestedBy: "47b21cea-6130-4124-8a95-207ace84477c",
      workspaceId: WS,
      requestedCount: 200,
    });

    expect(result.run).toMatchObject({
      id: "run-1",
      campaignName: "Prueba",
      requestedCount: 200,
      status: "queued",
    });
    expect(result.queue).toMatchObject({
      activeRuns: 1,
      queuedLeads: 200,
      readyLeads: 500,
      availableLeads: 200,
      blocked: false,
    });
  });

  it("blocks a batch that exceeds the already-enriched inventory", async () => {
    sql
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ locked_at: "2026-07-31T12:00:00.000Z" }])
      .mockResolvedValueOnce([{ active_runs: 0, queued_leads: 0, ready_leads: 80 }])
      .mockResolvedValueOnce([]);

    await expect(createSmartleadSyncRun({
      campaignId: "3742871",
      requestedBy: "47b21cea-6130-4124-8a95-207ace84477c",
      workspaceId: WS,
      requestedCount: 100,
    })).rejects.toMatchObject({
      queue: expect.objectContaining({ readyLeads: 80, availableLeads: 80 }),
    });
    expect(sql).toHaveBeenCalledTimes(4);
  });
});
