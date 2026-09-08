import { describe, expect, it, vi } from "vitest";

const { enqueueScrapeTask } = vi.hoisted(() => ({
  enqueueScrapeTask: vi.fn().mockResolvedValue("9c608cf6-b580-4cbe-9e7e-4db0b30586fd"),
}));

vi.mock("@/lib/security/session", () => ({
  requireApprovedSession: vi.fn().mockResolvedValue({
    user: {
      id: "00000000-0000-4000-8000-000000000001",
      email: "admin@example.com",
      approved: true,
      role: "admin",
      workspaceId: "11111111-1111-4111-8111-111111111111",
    },
  }),
  getWorkspaceId: vi.fn().mockResolvedValue("11111111-1111-4111-8111-111111111111"),
  isAdminSession: () => true,
}));
vi.mock("@/lib/security/rate-limit", () => ({
  rateLimit: vi.fn().mockResolvedValue({ allowed: true, count: 1 }),
  clientIp: vi.fn().mockReturnValue("127.0.0.1"),
  rateLimitHeaders: vi.fn().mockReturnValue({}),
}));
vi.mock("@/lib/tasks/service", () => ({ enqueueScrapeTask }));

import { POST } from "@/app/api/campaigns/route";

describe("POST /api/campaigns", () => {
  it("enqueues background work and responds immediately with taskId", async () => {
    const response = await POST(new Request("http://localhost/api/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        industry: "roofing",
        city: "Dallas",
        state: "TX",
        requirePhone: true,
      }),
    }));
    const body = await response.json();
    expect(response.status).toBe(202);
    expect(body).toEqual({
      taskId: "9c608cf6-b580-4cbe-9e7e-4db0b30586fd",
      status: "queued",
      leadsCount: 0,
    });
    expect(enqueueScrapeTask).toHaveBeenCalledWith(expect.objectContaining({
      provider: "overpass",
      industry: "roofing",
      city: "Dallas",
      state: "TX",
      requirePhone: true,
    }));
  });

  it("rejects a search without a bounded location", async () => {
    const response = await POST(new Request("http://localhost/api/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ industry: "roofing" }),
    }));
    expect(response.status).toBe(400);
  });

  it("accepts UK locations and preserves the region name", async () => {
    const response = await POST(new Request("http://localhost/api/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ industry: "roofing", country: "GB", city: "London", state: "Greater London" }),
    }));
    expect(response.status).toBe(202);
    expect(enqueueScrapeTask).toHaveBeenCalledWith(expect.objectContaining({ country: "GB", city: "London", state: "Greater London" }));
  });

  it("passes the daily niche marker to the queued task", async () => {
    const response = await POST(new Request("http://localhost/api/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ industry: "roofing", country: "US", city: "Houston", state: "TX", dailyNicheKey: "2026-07-20" }),
    }));
    expect(response.status).toBe(202);
    expect(enqueueScrapeTask).toHaveBeenCalledWith(expect.objectContaining({ dailyNicheKey: "2026-07-20" }));
  });

  it("passes the public Latino-audience evidence requirement", async () => {
    const response = await POST(new Request("http://localhost/api/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        industry: "restaurants",
        country: "US",
        city: "Miami",
        state: "FL",
        requireLatinoAudienceSignal: true,
      }),
    }));
    expect(response.status).toBe(202);
    expect(enqueueScrapeTask).toHaveBeenCalledWith(expect.objectContaining({
      requireLatinoAudienceSignal: true,
    }));
  });
});
