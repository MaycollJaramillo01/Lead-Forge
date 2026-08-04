import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildDedupeKey } from "@/lib/normalize";

const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }));
vi.mock("@/lib/db", () => ({ getSql: () => sqlMock }));

import { excludeRecentlySeen, prepareLead } from "@/lib/tasks/runner";
import type { NormalizedLead } from "@/lib/providers/types";

describe("buildDedupeKey: colisión de homónimos sin postal ni teléfono", () => {
  it("dos 'The Red Lion' en ciudades distintas producen claves distintas", () => {
    const york = buildDedupeKey("The Red Lion", "", "", "GB", "York");
    const leeds = buildDedupeKey("The Red Lion", "", "", "GB", "Leeds");
    expect(york).not.toBe(leeds);
    expect(york).toBe("red-lion|c:york|");
  });

  it("las claves de leads CON postal o teléfono no cambian (estabilidad histórica)", () => {
    // Mismos resultados que producía la firma anterior: no se invalida nada.
    expect(buildDedupeKey("Acme Roofing LLC", "75201", "(214) 555-0100", "US", "Dallas"))
      .toBe("acme-roofing|75201|5550100");
    expect(buildDedupeKey("Acme Roofing LLC", "75201", "", "US", "Dallas"))
      .toBe("acme-roofing|75201|");
    expect(buildDedupeKey("Acme Roofing LLC", "", "(214) 555-0100", "US", "Dallas"))
      .toBe("acme-roofing||5550100");
  });

  it("sin ciudad tampoco, degrada a la clave de solo-nombre como antes", () => {
    expect(buildDedupeKey("The Red Lion", "", "", "GB")).toBe("red-lion||");
  });
});

function lead(overrides: Partial<NormalizedLead> = {}): NormalizedLead {
  return {
    source: "openstreetmap", source_id: "node/1", business_name: "Acme Roofing",
    category: "Roofing", industry: "roofing", address: "1 Main St", city: "Dallas",
    state: "TX", zip: "75201", country: "US", phone: "", website: "", email: "",
    latitude: "", longitude: "", raw_tags: {}, captured_at: new Date(0).toISOString(),
    ...overrides,
  };
}

const WS = "11111111-1111-4111-8111-111111111111";

describe("excludeRecentlySeen: fusión en vez de descarte", () => {
  beforeEach(() => sqlMock.mockReset());

  it("conserva la recaptura que trae el teléfono que el registro guardado no tiene", async () => {
    const withPhone = prepareLead(lead({ phone: "(214) 555-0100" }));
    sqlMock.mockResolvedValue([{
      dedupe_key: withPhone.dedupeKey,
      stored_sin_telefono: true, stored_sin_web: false, stored_sin_email: false,
    }]);
    const kept = await excludeRecentlySeen([withPhone], WS);
    expect(kept).toHaveLength(1); // fluye a persistLead, cuyo upsert fusiona
  });

  it("la ventana de dedup se limita a la subcuenta que busca", async () => {
    const fresh = prepareLead(lead());
    sqlMock.mockResolvedValue([]);
    await excludeRecentlySeen([fresh], WS);
    // Sin este filtro, un negocio captado por otra subcuenta desaparecía de
    // esta búsqueda y esta subcuenta nunca llegaba a tenerlo.
    expect((sqlMock.mock.calls[0]?.[0] as TemplateStringsArray).join(" ")).toContain("workspace_id");
    expect(sqlMock.mock.calls[0]).toContain(WS);
  });

  it("descarta la recaptura que no aporta ningún dato nuevo", async () => {
    const bare = prepareLead(lead());
    sqlMock.mockResolvedValue([{
      dedupe_key: bare.dedupeKey,
      stored_sin_telefono: true, stored_sin_web: true, stored_sin_email: true,
    }]);
    expect(await excludeRecentlySeen([bare], WS)).toHaveLength(0);
  });

  it("descarta la recaptura con teléfono cuando el guardado ya tiene teléfono", async () => {
    const withPhone = prepareLead(lead({ phone: "(214) 555-0100" }));
    sqlMock.mockResolvedValue([{
      dedupe_key: withPhone.dedupeKey,
      stored_sin_telefono: false, stored_sin_web: false, stored_sin_email: false,
    }]);
    expect(await excludeRecentlySeen([withPhone], WS)).toHaveLength(0);
  });

  it("deja pasar sin cambios lo que no está en la ventana", async () => {
    const fresh = prepareLead(lead());
    sqlMock.mockResolvedValue([]);
    expect(await excludeRecentlySeen([fresh], WS)).toHaveLength(1);
  });
});
