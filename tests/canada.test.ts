import { describe, expect, it } from "vitest";
import { buildOverpassQL } from "@/lib/providers/overpass";
import { normalizePhone, normalizeZip } from "@/lib/normalize";
import { resolveLeadTimeZone } from "@/lib/outreach/channel";
import { autoSelectMarkets } from "@/lib/markets/dailyNiche";
import { createCampaignSchema } from "@/lib/validation";

describe("Canadá: normalización", () => {
  it("conserva el código postal alfanumérico (A1A 1A1 -> A1A1A1)", () => {
    expect(normalizeZip("M4M 2R6", "CA")).toBe("M4M2R6");
    expect(normalizeZip("m5j2e9", "CA")).toBe("M5J2E9");
  });

  it("no aplica el recorte numérico de EE. UU. a un postal canadiense", () => {
    // Con el criterio de US solo sobrevivirían los dígitos ("426") y el lead
    // perdería su ubicación real.
    expect(normalizeZip("M4M 2R6", "US")).toBe("426");
  });

  it("parsea teléfonos canadienses a E.164", () => {
    expect(normalizePhone("416-684-9751", "CA")).toBe("+14166849751");
    expect(normalizePhone("(514) 555-0123", "CA")).toBe("+15145550123");
  });
});

describe("Canadá: zona horaria", () => {
  it("resuelve provincias de huso único por código", () => {
    expect(resolveLeadTimeZone("CA", "AB")).toBe("America/Edmonton");
    expect(resolveLeadTimeZone("CA", "SK")).toBe("America/Regina");
    expect(resolveLeadTimeZone("CA", "NS")).toBe("America/Halifax");
  });

  it("resuelve ciudades grandes de provincias con varios husos", () => {
    expect(resolveLeadTimeZone("CA", "ON", null, null, "Toronto")).toBe("America/Toronto");
    expect(resolveLeadTimeZone("CA", "QC", null, null, "Montréal")).toBe("America/Toronto");
    expect(resolveLeadTimeZone("CA", "BC", null, null, "Vancouver")).toBe("America/Vancouver");
  });

  it("devuelve null en provincia multi-huso sin ciudad conocida, en vez de adivinar", () => {
    expect(resolveLeadTimeZone("CA", "ON", null, null, "Pueblo Desconocido")).toBeNull();
    expect(resolveLeadTimeZone("CA", "ON")).toBeNull();
  });

  it("prioriza las coordenadas sobre el mapa de provincias", () => {
    expect(resolveLeadTimeZone("CA", "ON", 49.28, -123.12)).toBe("America/Vancouver");
  });
});

describe("Canadá: consulta Overpass", () => {
  it("acota la provincia por ISO3166-2 (CA-ON), igual que EE. UU.", () => {
    const ql = buildOverpassQL("restaurants", {
      industry: "restaurants", city: "Toronto", state: "ON", country: "CA",
    });
    expect(ql).toContain('area["ISO3166-1"="CA"]["admin_level"="2"]->.country;');
    expect(ql).toContain('area["ISO3166-2"="CA-ON"]["admin_level"="4"]->.st;');
    expect(ql).toContain('area["name"="Toronto"]["boundary"="administrative"](area.st)->.searchArea;');
  });
});

describe("Canadá: mercados y validación", () => {
  it("prioriza Montreal, el área con mayor proporción latina de Canadá", () => {
    const markets = autoSelectMarkets("CA", new Date("2026-08-02T12:00:00Z"), 12);
    expect(markets.map((m) => m.city)).toContain("Montréal");
    expect(markets.map((m) => m.city)).toContain("Toronto");
  });

  it("acepta una campaña canadiense válida", () => {
    const parsed = createCampaignSchema.safeParse({
      industry: "restaurants", country: "CA", city: "Toronto", state: "ON",
    });
    expect(parsed.success).toBe(true);
  });

  it("rechaza un código postal canadiense mal formado", () => {
    const parsed = createCampaignSchema.safeParse({
      industry: "restaurants", country: "CA", city: "Toronto", zip: "12345",
    });
    expect(parsed.success).toBe(false);
  });
});
