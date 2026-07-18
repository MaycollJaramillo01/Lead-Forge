import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { discover } = vi.hoisted(() => ({ discover: vi.fn() }));

vi.mock("@/auth", () => ({
  auth: vi.fn().mockResolvedValue({ user: { email: "admin@example.com" } }),
}));

vi.mock("@/lib/industry/map", () => ({
  getIndustry: vi.fn().mockReturnValue({ slug: "roofing" }),
}));

vi.mock("@/lib/providers/googlePlaces", () => ({
  googlePlacesEnabled: vi.fn().mockReturnValue(true),
  googlePlacesProvider: { discover },
}));

import { POST } from "@/app/api/google-places/search/route";

describe("Google Places search route", () => {
  beforeEach(() => {
    discover.mockReset();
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

    expect(response.status).toBe(502);
    expect(body.error).toContain("API_KEY_HTTP_REFERRER_BLOCKED");
    expect(JSON.stringify(body)).not.toContain(process.env.GOOGLE_PLACES_API_KEY);
    expect(body).not.toHaveProperty("browserFallback");
  });
});
