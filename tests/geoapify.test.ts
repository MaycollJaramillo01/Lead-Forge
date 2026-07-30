import { beforeEach, describe, expect, it, vi } from "vitest";

const { get, isAxiosError, logUsage } = vi.hoisted(() => ({
  get: vi.fn(),
  isAxiosError: vi.fn(() => true),
  logUsage: vi.fn(),
}));

vi.mock("axios", () => ({
  default: { get, isAxiosError },
}));
vi.mock("@/lib/usage/log", () => ({
  logUsage,
  withinDailyBudget: vi.fn(async () => true),
}));

import { geocodeCity } from "@/lib/providers/geoapify";

describe("geocodeCity", () => {
  beforeEach(() => {
    vi.stubEnv("GEOAPIFY_API_KEY", "test-key");
    get.mockReset();
    logUsage.mockReset();
  });

  it("returns the bbox Geoapify reports for the city", async () => {
    get.mockResolvedValue({
      status: 200,
      data: { results: [{ bbox: { lat1: 32.9, lon1: -97.4, lat2: 32.6, lon2: -96.5 } }] },
    });
    const bbox = await geocodeCity("Dallas", "TX", "US");
    expect(bbox).toEqual([32.9, -97.4, 32.6, -96.5]);
    expect(get).toHaveBeenCalledWith(
      expect.stringContaining("/v1/geocode/search"),
      expect.objectContaining({ params: expect.objectContaining({ text: "Dallas, TX, US", type: "city" }) }),
    );
  });

  it("synthesizes a box around the centroid when Geoapify has no bbox", async () => {
    get.mockResolvedValue({ status: 200, data: { results: [{ lat: 51.5, lon: -0.12 }] } });
    const bbox = await geocodeCity("London", "Greater London", "GB");
    expect(bbox).toEqual([51.35, -0.27, 51.65, 0.03]);
  });

  it("returns null instead of throwing when Geoapify fails", async () => {
    get.mockRejectedValue({ response: { status: 500 } });
    const bbox = await geocodeCity("Nowhere", undefined, "US");
    expect(bbox).toBeNull();
  });
});
