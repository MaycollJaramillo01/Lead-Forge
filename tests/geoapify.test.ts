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

import { geocodeCity, geocodeZip, parseGeoapify } from "@/lib/providers/geoapify";

describe("geocodeCity", () => {
  beforeEach(() => {
    vi.stubEnv("GEOAPIFY_API_KEY", "test-key");
    get.mockReset();
    logUsage.mockReset();
  });

  it("returns the bbox Geoapify reports for the city", async () => {
    get.mockResolvedValue({
      status: 200,
      data: { results: [{ city: "Dallas", state_code: "TX", country_code: "us", bbox: { lat1: 32.9, lon1: -97.4, lat2: 32.6, lon2: -96.5 } }] },
    });
    const bbox = await geocodeCity("Dallas", "TX", "US");
    expect(bbox).toEqual([32.6, -97.4, 32.9, -96.5]);
    expect(get).toHaveBeenCalledWith(
      expect.stringContaining("/v1/geocode/search"),
      expect.objectContaining({ params: expect.objectContaining({ text: "Dallas, TX, US", type: "city" }) }),
    );
  });

  it("synthesizes a box around the centroid when Geoapify has no bbox", async () => {
    get.mockResolvedValue({ status: 200, data: { results: [{ city: "London", state: "Greater London", country_code: "gb", lat: 51.5, lon: -0.12 }] } });
    const bbox = await geocodeCity("London", "Greater London", "GB");
    expect(bbox).toEqual([51.35, -0.27, 51.65, 0.03]);
  });

  it("returns null instead of throwing when Geoapify fails", async () => {
    get.mockRejectedValue({ response: { status: 500 } });
    const bbox = await geocodeCity("Nowhere", undefined, "US");
    expect(bbox).toBeNull();
  });

  it("rejects a geocoder homonym from the wrong country", async () => {
    get.mockResolvedValue({
      status: 200,
      data: { results: [{ city: "Dallas", state_code: "TX", country_code: "ca", lat: 43.7, lon: -79.4 }] },
    });
    expect(await geocodeCity("Dallas", "TX", "US")).toBeNull();
  });

  it("requires an exact normalized ZIP from the requested country", async () => {
    get.mockResolvedValue({
      status: 200,
      data: { results: [{ postcode: "75201", country_code: "us", lat: 32.78, lon: -96.8 }] },
    });
    const bbox = await geocodeZip("75201", "US");
    expect(bbox).not.toBeNull();
    expect(bbox![0]).toBeCloseTo(32.73);
    expect(bbox![1]).toBeCloseTo(-96.85);
    expect(bbox![2]).toBeCloseTo(32.83);
    expect(bbox![3]).toBeCloseTo(-96.75);
  });
});

describe("Geoapify generic service classification", () => {
  it("drops generic service businesses that do not match the requested trade", () => {
    const leads = parseGeoapify([
      { properties: { place_id: "1", name: "Happy Paws Grooming", categories: "service.pet.grooming" } },
      { properties: { place_id: "2", name: "Acme Roofing", categories: "service" } },
    ], "roofing", "US");
    expect(leads.map((lead) => lead.business_name)).toEqual(["Acme Roofing"]);
  });

  it("drops results outside the requested city and bounding box", () => {
    const leads = parseGeoapify([
      { properties: { place_id: "1", name: "Dallas Dental", country_code: "us", city: "Dallas", state_code: "TX", lat: 32.78, lon: -96.8 } },
      { properties: { place_id: "2", name: "Irving Dental", country_code: "us", city: "Irving", state_code: "TX", lat: 32.81, lon: -96.95 } },
    ], "dental", "US", { city: "Dallas", state: "TX", bbox: [32.7, -96.9, 32.9, -96.7] });
    expect(leads.map((lead) => lead.business_name)).toEqual(["Dallas Dental"]);
  });
});
