import { describe, expect, it } from "vitest";
import { buildDiscoveryPlan } from "@/lib/providers/routing";

describe("persistent discovery routing", () => {
  it("uses OSM as primary for dense categories", () => {
    const plan = buildDiscoveryPlan(
      { industry: "restaurants", country: "US", city: "Dallas" },
      { geoapify: false },
    );
    expect(plan.strategy).toBe("osm_dense");
    expect(plan.primary[0]).toBe("openstreetmap");
    expect(plan.primary).not.toContain("chamber_directory");
    expect(plan.primary).not.toContain("license_registry");
    expect(plan.fallback).toEqual([]);
  });

  it("uses directories first and OSM as fallback for US trades", () => {
    const plan = buildDiscoveryPlan(
      { industry: "roofing", country: "US", city: "Dallas" },
      { geoapify: true },
    );
    expect(plan.strategy).toBe("directory_first");
    expect(plan.primary).toContain("chamber_directory");
    expect(plan.primary).toContain("license_registry");
    expect(plan.primary).toContain("geoapify");
    expect(plan.fallback).toEqual(["openstreetmap"]);
    expect(plan.allSources).not.toContain("google_places");
  });

  it("keeps OSM primary for trades outside the US market", () => {
    const plan = buildDiscoveryPlan(
      { industry: "roofing", country: "GB", city: "London" },
      { geoapify: false },
    );
    expect(plan.strategy).toBe("osm_dense");
    expect(plan.primary[0]).toBe("openstreetmap");
  });
});
