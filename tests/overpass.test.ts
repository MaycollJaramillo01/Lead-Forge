import { describe, expect, it } from "vitest";
import { buildAreaProbeQL, buildOverpassQL, parseOverpassResponse, probeFoundArea } from "@/lib/providers/overpass";

describe("buildOverpassQL", () => {
  it("builds a city-area query (zero geocoding) for roofing in Dallas TX", () => {
    const ql = buildOverpassQL("roofing", { industry: "roofing", city: "Dallas", state: "TX" });
    expect(ql).toContain('area["ISO3166-2"="US-TX"]["admin_level"="4"]->.st;');
    expect(ql).toContain('area["name"="Dallas"]["boundary"="administrative"](area.st)->.searchArea;');
    expect(ql).toContain('node["craft"="roofer"](area.searchArea)(area.country);');
    expect(ql).toContain('node["shop"="roofer"](area.searchArea)(area.country);');
    expect(ql).toContain("out center tags;");
  });

  it("builds an around query for center+radius", () => {
    const ql = buildOverpassQL("hvac", {
      industry: "hvac",
      center: { lat: 32.78, lon: -96.8 },
      radiusKm: 10,
    });
    expect(ql).toContain('node["craft"="hvac"](around:10000,32.78,-96.8);');
  });

  // El ejemplo era Londres, pero ese caso no existe en OSM y devolvía área
  // vacía (ver el test dedicado más abajo). Se usa Leeds, que sí anida.
  it("scopes a UK city to its administrative region and country", () => {
    const ql = buildOverpassQL("roofing", { industry: "roofing", city: "Leeds", state: "West Yorkshire", country: "GB" });
    expect(ql).toContain('area["ISO3166-1"="GB"]["admin_level"="2"]->.country;');
    expect(ql).toContain('area["name"="West Yorkshire"]["boundary"="administrative"]->.st;');
    expect(ql).toContain('area["name"="Leeds"]["boundary"="administrative"](area.st)->.searchArea;');
    expect(ql).toContain('node["craft"="roofer"](area.searchArea)(area.country);');
  });

  it("builds a bbox query", () => {
    const ql = buildOverpassQL("dental", {
      industry: "dental",
      bbox: [32.6, -97.0, 32.9, -96.6],
    });
    expect(ql).toContain('node["amenity"="dentist"](32.6,-97,32.9,-96.6);');
  });

  it("queries broad tags (office=company) alongside specific cleaning tags", () => {
    const ql = buildOverpassQL("cleaning", { industry: "cleaning", city: "London", state: "Greater London", country: "GB" });
    expect(ql).toContain('node["craft"="cleaning"](area.searchArea)(area.country);');
    expect(ql).toContain('node["shop"="dry_cleaning"](area.searchArea)(area.country);');
    expect(ql).toContain('node["office"="company"](area.searchArea)(area.country);');
  });

  // Verificado contra Overpass: no existe ninguna relación administrativa
  // "London" (ni dentro de Greater London ni en su bbox), así que la consulta
  // anidada devolvía área vacía y 0 leads en el mercado más grande del Reino
  // Unido. El área "Greater London" tiene 6.040 restaurantes.
  it("resuelve Londres por su límite real 'Greater London', sin anidarlo en sí mismo", () => {
    const ql = buildOverpassQL("restaurants", {
      industry: "restaurants", city: "London", state: "Greater London", country: "GB",
    });
    expect(ql).toContain('area["name"="Greater London"]["boundary"="administrative"]->.searchArea;');
    expect(ql).not.toContain('area["name"="London"]');
    expect(ql).not.toContain("->.st;");
  });

  it("no altera otras ciudades británicas que sí existen como límite", () => {
    const ql = buildOverpassQL("restaurants", {
      industry: "restaurants", city: "Manchester", state: "Greater Manchester", country: "GB",
    });
    expect(ql).toContain('area["name"="Greater Manchester"]["boundary"="administrative"]->.st;');
    expect(ql).toContain('area["name"="Manchester"]["boundary"="administrative"](area.st)->.searchArea;');
  });

  it("throws on unknown industry", () => {
    expect(() => buildOverpassQL("aliens", { industry: "aliens", city: "Dallas" })).toThrow();
  });
});

describe("buildAreaProbeQL / probeFoundArea (guardia contra el cero silencioso)", () => {
  it("genera el probe solo para búsquedas por ciudad", () => {
    expect(buildAreaProbeQL({ industry: "restaurants", city: "Toronto", state: "ON", country: "CA" }))
      .toContain(".searchArea out count;");
    expect(buildAreaProbeQL({ industry: "restaurants", bbox: [1, 2, 3, 4] })).toBeNull();
    expect(buildAreaProbeQL({ industry: "restaurants", center: { lat: 1, lon: 2 }, radiusKm: 5 })).toBeNull();
  });

  it("interpreta la respuesta out count de Overpass (verificada en vivo)", () => {
    // Shape real: Toronto -> areas 1; ciudad inexistente -> areas 0.
    expect(probeFoundArea({ elements: [{ type: "count", id: 0, tags: { areas: "1", total: "1" } } as never] })).toBe(true);
    expect(probeFoundArea({ elements: [{ type: "count", id: 0, tags: { areas: "0", total: "0" } } as never] })).toBe(false);
    expect(probeFoundArea({ elements: [] })).toBe(false);
  });

  it("no genera probe redundante para el caso ya resuelto por alias", () => {
    const ql = buildAreaProbeQL({ industry: "restaurants", city: "London", state: "Greater London", country: "GB" });
    expect(ql).toContain('area["name"="Greater London"]');
  });
});

describe("errores de industria", () => {
  it("throws on unknown industry (probe path included)", () => {
    expect(() => buildOverpassQL("aliens", { industry: "aliens", city: "Dallas" })).toThrow();
  });
});

describe("parseOverpassResponse", () => {
  it("maps nodes and way-centers, skipping unnamed elements", () => {
    const leads = parseOverpassResponse(
      {
        elements: [
          {
            type: "node",
            id: 1,
            lat: 32.78,
            lon: -96.8,
            tags: {
              name: "Acme Roofing",
              phone: "+1 214-555-0182",
              website: "http://acme-roofing.com",
              "addr:city": "Dallas",
              "addr:state": "TX",
              "addr:postcode": "75201",
            },
          },
          {
            type: "way",
            id: 2,
            center: { lat: 32.79, lon: -96.81 },
            tags: { name: "Bob's Roofs" },
          },
          { type: "node", id: 3, lat: 1, lon: 1, tags: { amenity: "bench" } }, // unnamed → skip
        ],
      },
      "roofing",
    );
    expect(leads).toHaveLength(2);
    expect(leads[0]).toMatchObject({
      source: "openstreetmap",
      source_id: "node/1",
      business_name: "Acme Roofing",
      city: "Dallas",
      state: "TX",
      zip: "75201",
      industry: "roofing",
    });
    expect(leads[1].latitude).toBe("32.79"); // from way center
  });

  it("marks parsed UK leads with GB", () => {
    const [lead] = parseOverpassResponse({ elements: [{ type: "node", id: 9, tags: { name: "London Roofing", phone: "020 7946 0958" } }] }, "roofing", "GB");
    expect(lead.country).toBe("GB");
  });

  it("drops office=company offices that don't read as cleaning, keeps real cleaners", () => {
    const leads = parseOverpassResponse(
      {
        elements: [
          { type: "node", id: 1, lat: 1, lon: 1, tags: { name: "Accenture", office: "company" } },
          { type: "node", id: 2, lat: 1, lon: 1, tags: { name: "2 Sisters Food Group Head Office", office: "company" } },
          { type: "node", id: 3, lat: 1, lon: 1, tags: { name: "MVL Cleaning Services", office: "company" } },
          { type: "node", id: 4, lat: 1, lon: 1, tags: { name: "Cleanur Services", office: "company" } },
          { type: "node", id: 5, lat: 1, lon: 1, tags: { name: "Spotless Window Valeting", craft: "cleaning" } },
        ],
      },
      "cleaning",
      "GB",
    );
    expect(leads.map((l) => l.business_name)).toEqual([
      "MVL Cleaning Services",
      "Cleanur Services",
      "Spotless Window Valeting",
    ]);
  });

  // framing no tiene etiqueta específica propia (craft=carpenter ya es de
  // remodeling y cubre al carpintero de muebles), así que TODO pasa por el
  // nombre: sin ese filtro, la consulta amplia devolvería cada oficina.
  it("framing: solo entra lo que el nombre sostiene como estructura de obra", () => {
    const leads = parseOverpassResponse(
      {
        elements: [
          { type: "node", id: 1, lat: 1, lon: 1, tags: { name: "Hermanos Framing LLC", office: "company" } },
          { type: "node", id: 2, lat: 1, lon: 1, tags: { name: "Lone Star Truss Co", shop: "trade" } },
          { type: "node", id: 3, lat: 1, lon: 1, tags: { name: "Estructuras Morales", office: "company" } },
          { type: "node", id: 4, lat: 1, lon: 1, tags: { name: "Wells Fargo", office: "company" } },
          { type: "node", id: 5, lat: 1, lon: 1, tags: { name: "Village Cabinet Makers", craft: "carpenter" } },
        ],
      },
      "framing",
    );
    expect(leads.map((l) => l.business_name)).toEqual([
      "Hermanos Framing LLC",
      "Lone Star Truss Co",
      "Estructuras Morales",
    ]);
  });
});

/**
 * Verificado contra Nominatim el 2026-08-18: 5 de las 15 plazas del Reino
 * Unido y 2 de las 14 de España no existen en OSM con su nombre corriente, y
 * la consulta corría sobre un área vacía devolviendo CERO en silencio.
 * Edimburgo cerró una tarea de restaurantes en 0 leads sin marcar error.
 */
describe("alias de ciudades cuyo límite OSM se llama distinto", () => {
  it("traduce el nombre corriente al nombre real del área", () => {
    const ql = buildOverpassQL("restaurants", {
      industry: "restaurants", country: "GB", city: "Edinburgh", state: "Scotland",
    });
    expect(ql).toContain('area["name"="City of Edinburgh"]');
    expect(ql).not.toContain('area["name"="Edinburgh"]');
  });

  // "City of Leicester" es autoridad unitaria: NO cae dentro del área
  // "Leicestershire", así que anidarla por región vuelve a dar vacío.
  it("no anida por región cuando hay alias", () => {
    const ql = buildOverpassQL("restaurants", {
      industry: "restaurants", country: "GB", city: "Leicester", state: "Leicestershire",
    });
    expect(ql).toContain('area["name"="City of Leicester"]');
    expect(ql).not.toContain('area["name"="Leicestershire"]');
    expect(ql).not.toContain("area.st");
  });

  it("sigue anidando por región cuando la ciudad no tiene alias", () => {
    const ql = buildOverpassQL("restaurants", {
      industry: "restaurants", country: "GB", city: "Manchester", state: "Greater Manchester",
    });
    expect(ql).toContain('area["name"="Greater Manchester"]');
    expect(ql).toContain("area.st");
  });

  it("cubre los acentos y los nombres bilingües de España", () => {
    expect(buildOverpassQL("hotels", { industry: "hotels", country: "ES", city: "Valencia" }))
      .toContain('area["name"="València"]');
    expect(buildOverpassQL("hotels", { industry: "hotels", country: "ES", city: "Alicante" }))
      .toContain('area["name"="Alacant / Alicante"]');
  });
});
