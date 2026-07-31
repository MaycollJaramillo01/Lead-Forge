import { beforeEach, describe, expect, it, vi } from "vitest";

const { send, rateLimit, auth, recordSecurityEvent } = vi.hoisted(() => ({
  send: vi.fn().mockResolvedValue({ ids: ["evt_123"] }),
  rateLimit: vi.fn().mockResolvedValue({ allowed: true, count: 1 }),
  auth: vi.fn().mockResolvedValue({
    user: { id: "user-1", approved: true, role: "admin" },
  }),
  recordSecurityEvent: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/inngest/client", () => ({ inngest: { send } }));
vi.mock("@/lib/security/rate-limit", () => ({ rateLimit }));
vi.mock("@/lib/security/audit-log", () => ({ recordSecurityEvent }));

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
      user: { id: "user-1", approved: true, role: "admin" },
    });
    recordSecurityEvent.mockClear();
  });

  it("queues a smartlead/sync.requested event and responds 202 immediately", async () => {
    const response = await POST(postRequest({ campaignId: "3742871", limit: 200 }));
    const body = await response.json();

    expect(response.status).toBe(202);
    expect(body).toMatchObject({
      accepted: true,
      campaignId: "3742871",
      limit: 200,
      eventIds: ["evt_123"],
    });
    expect(send).toHaveBeenCalledWith({
      name: "smartlead/sync.requested",
      data: { campaignId: "3742871", limit: 200, requestedBy: "user-1" },
    });
  });

  it("rejects unauthenticated requests without queuing anything", async () => {
    auth.mockResolvedValueOnce(null);

    const response = await POST(postRequest({ campaignId: "3742871", limit: 200 }));

    expect(response.status).toBe(401);
    expect(send).not.toHaveBeenCalled();
  });

  it("rejects a request without a campaignId", async () => {
    const response = await POST(postRequest({ limit: 200 }));

    expect(response.status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it("returns 429 once the per-user rate limit is exceeded", async () => {
    rateLimit.mockResolvedValueOnce({ allowed: false, count: 3 });

    const response = await POST(postRequest({ campaignId: "3742871", limit: 200 }));
    const body = await response.json();

    expect(response.status).toBe(429);
    expect(body.error).toMatch(/wait/i);
    expect(send).not.toHaveBeenCalled();
  });

  it("defaults the batch limit to 200 when omitted", async () => {
    const response = await POST(postRequest({ campaignId: "3742871" }));
    const body = await response.json();

    expect(response.status).toBe(202);
    expect(body.limit).toBe(200);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ limit: 200 }) }),
    );
  });
});
