import { beforeEach, describe, expect, it, vi } from "vitest";

const WS = "11111111-1111-4111-8111-111111111111";

const {
  send,
  rateLimit,
  auth,
  recordSecurityEvent,
  createSmartleadSyncRun,
  attachSmartleadEvent,
  failSmartleadRun,
  SmartleadQueueCapacityError,
  queue,
} = vi.hoisted(() => {
  const queueState = {
    activeRuns: 1,
    queuedLeads: 200,
    readyLeads: 500,
    maxActiveRuns: 2,
    maxQueuedLeads: 400,
    availableLeads: 200,
    blocked: true,
    reason: "Ya hay 2 ejecuciones activas.",
  };
  class QueueCapacityError extends Error {
    queue: typeof queueState;
    constructor(queueValue: typeof queueState) {
      super(queueValue.reason);
      this.queue = queueValue;
    }
  }
  return {
  send: vi.fn().mockResolvedValue({ ids: ["evt_123"] }),
  rateLimit: vi.fn().mockResolvedValue({ allowed: true, count: 1 }),
  auth: vi.fn().mockResolvedValue({
    user: { id: "user-1", approved: true, role: "admin", workspaceId: "11111111-1111-4111-8111-111111111111" },
  }),
  recordSecurityEvent: vi.fn().mockResolvedValue(undefined),
  createSmartleadSyncRun: vi.fn().mockResolvedValue({
    run: { id: "run-1" },
    queue: queueState,
  }),
  attachSmartleadEvent: vi.fn().mockResolvedValue(undefined),
  failSmartleadRun: vi.fn().mockResolvedValue(undefined),
  SmartleadQueueCapacityError: QueueCapacityError,
  queue: queueState,
};
});

vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/inngest/client", () => ({ inngest: { send } }));
vi.mock("@/lib/security/rate-limit", () => ({ rateLimit }));
vi.mock("@/lib/security/audit-log", () => ({ recordSecurityEvent }));
vi.mock("@/lib/smartlead-runs", () => ({
  createSmartleadSyncRun,
  attachSmartleadEvent,
  failSmartleadRun,
  SMARTLEAD_MAX_BATCH_SIZE: 400,
  SmartleadQueueCapacityError,
}));

import { POST } from "@/app/api/export/smartlead/route";

function postRequest(body: unknown) {
  return new Request("http://localhost/api/export/smartlead", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/export/smartlead", () => {
  beforeEach(() => {
    send.mockClear();
    rateLimit.mockReset().mockResolvedValue({ allowed: true, count: 1 });
    auth.mockReset().mockResolvedValue({
      user: { id: "user-1", approved: true, role: "admin", workspaceId: "11111111-1111-4111-8111-111111111111" },
    });
    recordSecurityEvent.mockClear();
    createSmartleadSyncRun.mockReset().mockResolvedValue({
      run: { id: "run-1" },
      queue,
    });
    attachSmartleadEvent.mockReset().mockResolvedValue(undefined);
    failSmartleadRun.mockReset().mockResolvedValue(undefined);
  });

  it("queues a smartlead/sync.requested event and responds 202 immediately", async () => {
    const response = await POST(postRequest({
      campaignId: "3742871",
      campaignName: "US · Sin sitio web · EN · Batch 1",
      segmentId: "us-sin-sitio-web-en",
      limit: 200,
    }));
    const body = await response.json();

    expect(response.status).toBe(202);
    expect(body).toMatchObject({
      accepted: true,
      campaignId: "3742871",
      segmentId: "us-sin-sitio-web-en",
      limit: 200,
      runId: "run-1",
      eventIds: ["evt_123"],
    });
    // workspaceId tiene que viajar en el evento: el cron corre sin sesión y sin
    // él tomaría leads de cualquier cliente para la campaña de otro.
    expect(send).toHaveBeenCalledWith({
      name: "smartlead/sync.requested",
      data: {
        runId: "run-1",
        campaignId: "3742871",
        workspaceId: WS,
        limit: 200,
        segmentId: "us-sin-sitio-web-en",
        requestedBy: "user-1",
      },
    });
    expect(attachSmartleadEvent).toHaveBeenCalledWith("run-1", "evt_123");
  });

  it("rejects unauthenticated requests without queuing anything", async () => {
    auth.mockResolvedValueOnce(null);

    const response = await POST(postRequest({
      campaignId: "3742871",
      campaignName: "US · Sin sitio web · EN · Batch 1",
      segmentId: "us-sin-sitio-web-en",
      limit: 200,
    }));

    expect(response.status).toBe(401);
    expect(send).not.toHaveBeenCalled();
  });

  it("rejects a request without a campaignId", async () => {
    const response = await POST(postRequest({
      limit: 200,
      segmentId: "us-sin-sitio-web-en",
      campaignName: "US · Sin sitio web · EN · Batch 1",
    }));

    expect(response.status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it("rejects a request without a segmentId", async () => {
    const response = await POST(postRequest({
      campaignId: "3742871",
      campaignName: "US · Sin sitio web · EN · Batch 1",
      limit: 200,
    }));

    expect(response.status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it("rejects when campaignName does not match the segment", async () => {
    const response = await POST(postRequest({
      campaignId: "3742871",
      campaignName: "Wrong campaign",
      segmentId: "us-sin-sitio-web-en",
      limit: 200,
    }));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.expectedCampaignName).toBe("US · Sin sitio web · EN · Batch 1");
    expect(send).not.toHaveBeenCalled();
  });

  it("returns 429 once the per-user rate limit is exceeded", async () => {
    rateLimit.mockResolvedValueOnce({ allowed: false, count: 3 });

    const response = await POST(postRequest({
      campaignId: "3742871",
      campaignName: "US · Sin sitio web · EN · Batch 1",
      segmentId: "us-sin-sitio-web-en",
      limit: 200,
    }));
    const body = await response.json();

    expect(response.status).toBe(429);
    expect(body.error).toMatch(/wait/i);
    expect(send).not.toHaveBeenCalled();
  });

  it("defaults the batch limit to 200 when omitted", async () => {
    const response = await POST(postRequest({
      campaignId: "3742871",
      campaignName: "US · Sin sitio web · EN · Batch 1",
      segmentId: "us-sin-sitio-web-en",
    }));
    const body = await response.json();

    expect(response.status).toBe(202);
    expect(body.limit).toBe(200);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ limit: 200, segmentId: "us-sin-sitio-web-en" }) }),
    );
  });

  it("returns 409 and does not queue when the Smartlead queue is full", async () => {
    createSmartleadSyncRun.mockRejectedValueOnce(
      new SmartleadQueueCapacityError(queue),
    );

    const response = await POST(postRequest({
      campaignId: "3742871",
      campaignName: "US · Sin sitio web · EN · Batch 1",
      segmentId: "us-sin-sitio-web-en",
      limit: 200,
    }));
    const body = await response.json();

    expect(response.status).toBe(409);
    expect(body.queue).toEqual(queue);
    expect(send).not.toHaveBeenCalled();
  });

  it("marks the run failed when Inngest cannot accept the event", async () => {
    send.mockRejectedValueOnce(new Error("Inngest unavailable"));

    const response = await POST(postRequest({
      campaignId: "3742871",
      campaignName: "US · Sin sitio web · EN · Batch 1",
      segmentId: "us-sin-sitio-web-en",
      limit: 200,
    }));

    expect(response.status).toBe(502);
    expect(failSmartleadRun).toHaveBeenCalledWith("run-1", "Inngest unavailable");
  });

  it("keeps the accepted response when optional event metadata cannot be stored", async () => {
    attachSmartleadEvent.mockRejectedValueOnce(new Error("database timeout"));

    const response = await POST(postRequest({
      campaignId: "3742871",
      campaignName: "US · Sin sitio web · EN · Batch 1",
      segmentId: "us-sin-sitio-web-en",
      limit: 200,
    }));

    expect(response.status).toBe(202);
    expect(failSmartleadRun).not.toHaveBeenCalled();
  });
});
