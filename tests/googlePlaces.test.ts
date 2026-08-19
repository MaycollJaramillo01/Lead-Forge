import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/usage/log", () => ({
  logUsage: vi.fn().mockResolvedValue(undefined),
  requestHash: vi.fn().mockReturnValue("request-hash"),
  withinMonthlyBudget: vi.fn().mockResolvedValue(true),
}));

import {
  buildLatinoQueries,
  buildUkQueries,
  discoverPlaces,
  googlePlacesProvider,
  parseGooglePlace,
} from "@/lib/providers/googlePlaces";

describe("Google Places live search", () => {
  beforeEach(() => {
    process.env.GOOGLE_PLACES_API_KEY = "test-key";
    process.env.GOOGLE_PLACES_MAX_QUERIES = "2";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    delete process.env.GOOGLE_PLACES_API_KEY;
    delete process.env.GOOGLE_PLACES_MAX_QUERIES;
  });

  it("expands an industry into Spanish and English Latino queries", () => {
    const queries = buildLatinoQueries({
      industry: "roofing",
      city: "Houston",
      state: "TX",
    });
    expect(queries).toHaveLength(3);
    expect(queries[0]).toBe("techadores en Houston, TX");
    expect(queries[1]).toContain("Roofing latino");
    expect(queries[2]).toContain("hispanic owned");
  });

  it("builds English queries for a UK market", () => {
    const queries = buildUkQueries({ industry: "roofing", city: "London", state: "Greater London", country: "GB" });
    expect(queries[0]).toBe("Roofing in London, Greater London");
    expect(queries).toHaveLength(3);
  });

  it("normalizes an operational place and omits closed places", () => {
    const lead = parseGooglePlace({
      id: "place-1",
      displayName: { text: "Techos García" },
      formattedAddress: "123 Main St, Houston, TX 77002, USA",
      addressComponents: [
        { longText: "Houston", shortText: "Houston", types: ["locality"] },
        { longText: "Texas", shortText: "TX", types: ["administrative_area_level_1"] },
        { longText: "77002", shortText: "77002", types: ["postal_code"] },
      ],
      businessStatus: "OPERATIONAL",
      nationalPhoneNumber: "(713) 555-0100",
      location: { latitude: 29.75, longitude: -95.36 },
    }, "roofing", "techadores en Houston");

    expect(lead).toMatchObject({
      source_id: "place-1",
      business_name: "Techos García",
      city: "Houston",
      state: "TX",
      zip: "77002",
      website: "",
    });
    expect(parseGooglePlace({
      id: "closed",
      displayName: { text: "Closed" },
      businessStatus: "CLOSED_PERMANENTLY",
    }, "roofing", "query")).toBeNull();
  });

  it("deduplicates places returned by bilingual queries", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        places: [{
          id: "same-place",
          displayName: { text: "Latino Roofing LLC" },
          businessStatus: "OPERATIONAL",
          nationalPhoneNumber: "(214) 555-0100",
        }],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const results = await googlePlacesProvider.discover({
      industry: "roofing",
      city: "Dallas",
      state: "TX",
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(results).toHaveLength(1);
    expect(results[0].source_id).toBe("same-place");
  });

  /**
   * El cupo gratuito son 1.000 llamadas/mes. Usado como refuerzo de los rubros
   * que OSM no cubre, una sola consulta por tarea cubre el triple de tareas
   * que las tres consultas bilingües del modo exploración.
   */
  it("gasta una sola consulta cuando se lo llama como refuerzo", async () => {
    process.env.GOOGLE_PLACES_MAX_QUERIES = "3";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ places: [] }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await discoverPlaces({ industry: "roofing", city: "Dallas", state: "TX" }, 1);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
