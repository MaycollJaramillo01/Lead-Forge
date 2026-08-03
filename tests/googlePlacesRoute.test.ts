import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { discover, googlePlacesEnabled } = vi.hoisted(() => ({
  discover: vi.fn(),
  googlePlacesEnabled: vi.fn(),
}));

vi.mock("@/lib/security/session", () => ({
  requireApprovedSession: vi.fn().mockResolvedValue({
    user: { id: "00000000-0000-4000-8000-000000000001", email: "admin@example.com", approved: true, role: "admin" },
  }),
}));
vi.mock("@/lib/security/rate-limit", () => ({
  rateLimit: vi.fn().mockResolvedValue({ allowed: true, count: 1 }),
  clientIp: vi.fn().mockReturnValue("127.0.0.1"),
  rateLimitHeaders: vi.fn().mockReturnValue({}),
}));

vi.mock("@/lib/industry/map", () => ({
  getIndustry: vi.fn().mockReturnValue({ slug: "roofing" }),
}));

vi.mock("@/lib/providers/googlePlaces", () => ({
  googlePlacesEnabled,
  googlePlacesProvider: { discover },
}));

import { POST } from "@/app/api/google-places/search/route";

describe("Google Places search route", () => {
  beforeEach(() => {
    discover.mockReset();
    googlePlacesEnabled.mockReset().mockReturnValue(true);
    process.env.GOOGLE_PLACES_API_KEY = "server-only-key";
  });

  afterEach(() => {
    delete process.env.GOOGLE_PLACES_API_KEY;
  });

  it("never returns the server key when Google rejects its restrictions", async () => {
    discover.mockRejectedValueOnce(
      new Error("Requests from referer are blocked: API_KEY_HTTP_REFERRER_BLOCKED"),
    );

    const response = await POST(new Request("http://localhost/api/google-places/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ industry: "roofing", city: "Houston", state: "TX" }),
    }));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.code).toBe("GOOGLE_PLACES_KEY_RESTRICTED");
    expect(body.error).not.toContain("API_KEY_HTTP_REFERRER_BLOCKED");
    expect(JSON.stringify(body)).not.toContain(process.env.GOOGLE_PLACES_API_KEY);
    expect(body).not.toHaveProperty("browserFallback");
  });

  it("reports a missing server key without calling Google", async () => {
    googlePlacesEnabled.mockReturnValue(false);

    const response = await POST(new Request("http://localhost/api/google-places/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ industry: "roofing", city: "Houston", state: "TX" }),
    }));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.code).toBe("GOOGLE_PLACES_NOT_CONFIGURED");
    expect(discover).not.toHaveBeenCalled();
  });

  it("accepts a UK postcode and passes the GB market to the provider", async () => {
    discover.mockResolvedValueOnce([]);
    const response = await POST(new Request("http://localhost/api/google-places/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ industry: "roofing", country: "GB", city: "London", state: "Greater London", zip: "SW1A 1AA" }),
    }));

    expect(response.status).toBe(200);
    expect(discover).toHaveBeenCalledWith(expect.objectContaining({ country: "GB", zip: "SW1A 1AA" }));
  });
});