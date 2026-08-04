import { beforeEach, describe, expect, it, vi } from "vitest";

const WS = "11111111-1111-4111-8111-111111111111";

const { auth, getSmartleadDashboard } = vi.hoisted(() => ({
  auth: vi.fn(),
  getSmartleadDashboard: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/smartlead-runs", () => ({ getSmartleadDashboard }));

import { GET } from "@/app/api/export/smartlead/status/route";

const dashboard = {
  queue: {
    activeRuns: 1,
    queuedLeads: 200,
    readyLeads: 500,
    maxActiveRuns: 2,
    maxQueuedLeads: 400,
    availableLeads: 200,
    blocked: false,
    reason: null,
  },
  automation: {
    enabled: true,
    targetReadyLeads: 500,
    batchSize: 20,
    intervalMinutes: 10,
  },
  totals: {
    pendingLeads: 22_979,
    enrichingNow: 180,
    readyToSend: 20,
    enriched24h: 220,
    sent24h: 186,
    failed24h: 14,
    sentTotal: 391,
  },
  chart: [],
  runs: [],
  updatedAt: "2026-07-31T12:00:00.000Z",
};

describe("GET /api/export/smartlead/status", () => {
  beforeEach(() => {
    auth.mockReset().mockResolvedValue({ user: { id: "user-1", approved: true, workspaceId: "11111111-1111-4111-8111-111111111111" } });
    getSmartleadDashboard.mockReset().mockResolvedValue(dashboard);
  });

  it("returns the operational dashboard for an approved user", async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(dashboard);
  });

  it("rejects unauthenticated requests", async () => {
    auth.mockResolvedValueOnce(null);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(getSmartleadDashboard).not.toHaveBeenCalled();
  });
});
