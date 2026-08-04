import { beforeEach, describe, expect, it, vi } from "vitest";

const WS = "11111111-1111-4111-8111-111111111111";

const { listSmartleadCampaigns, countSmartleadPending, requireApprovedSession } = vi.hoisted(() => ({
  listSmartleadCampaigns: vi.fn(),
  countSmartleadPending: vi.fn().mockResolvedValue(0),
  requireApprovedSession: vi.fn().mockResolvedValue({ user: { id: "user-1", approved: true, workspaceId: "11111111-1111-4111-8111-111111111111" } }),
}));

vi.mock("@/lib/smartlead", () => ({ listSmartleadCampaigns }));
vi.mock("@/lib/smartlead-sync", () => ({ countSmartleadPending }));
vi.mock("@/lib/security/session", () => ({ requireApprovedSession }));

import { GET } from "@/app/api/export/smartlead/campaigns/route";

describe("GET /api/export/smartlead/campaigns", () => {
  beforeEach(() => {
    listSmartleadCampaigns.mockReset();
    countSmartleadPending.mockReset().mockResolvedValue(362);
    requireApprovedSession.mockReset().mockResolvedValue({ user: { id: "user-1", approved: true, workspaceId: "11111111-1111-4111-8111-111111111111" } });
  });

  it("returns the campaign list and pending count for an authenticated user", async () => {
    listSmartleadCampaigns.mockResolvedValueOnce({
      ok: true,
      campaigns: [{ id: "3742871", name: "CampaÃ±a Prueba LeadForge", status: "DRAFTED" }],
    });

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      campaigns: [{ id: "3742871", name: "CampaÃ±a Prueba LeadForge", status: "DRAFTED" }],
      pendingLeads: 362,
    });
  });

  it("rejects unauthenticated requests", async () => {
    requireApprovedSession.mockResolvedValueOnce(null);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(listSmartleadCampaigns).not.toHaveBeenCalled();
    expect(countSmartleadPending).not.toHaveBeenCalled();
  });

  it("forwards the Smartlead error status and still includes the pending count", async () => {
    listSmartleadCampaigns.mockResolvedValueOnce({
      ok: false,
      status: 401,
      error: "Smartlead request failed with HTTP 401",
    });

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toEqual({ error: "Smartlead request failed with HTTP 401", pendingLeads: 362 });
  });
});