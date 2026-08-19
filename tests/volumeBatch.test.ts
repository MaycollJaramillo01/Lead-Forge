import { describe, expect, it } from "vitest";
import {
  buildVolumeCombos,
  volumeDayNumber,
  VOLUME_INDUSTRIES,
  VOLUME_MARKETS,
  WORKSPACE_CAPTURE_PROFILES,
} from "@/lib/markets/volumeBatch";

describe("buildVolumeCombos", () => {
  it("produces cities × industries combinations", () => {
    const combos = buildVolumeCombos({ cities: 3, industries: 4, offset: 0 });
    expect(combos).toHaveLength(12);
    expect(new Set(combos.map((c) => `${c.city}|${c.industry}`)).size).toBe(12);
  });

  it("only emits known markets and industries", () => {
    const cities = new Set(VOLUME_MARKETS.map((m) => m.city));
    const industries = new Set(VOLUME_INDUSTRIES);
    for (const combo of buildVolumeCombos({ cities: 5, industries: 5, offset: 3 })) {
      expect(cities.has(combo.city)).toBe(true);
      expect(industries.has(combo.industry)).toBe(true);
    }
  });

  it("rotates to a different window on the next day so the 30-day dedup doesn't starve it", () => {
    const today = buildVolumeCombos({ cities: 4, industries: 4, offset: 10 });
    const tomorrow = buildVolumeCombos({ cities: 4, industries: 4, offset: 11 });
    const key = (list: typeof today) => list.map((c) => `${c.city}|${c.industry}`).join(",");
    expect(key(today)).not.toEqual(key(tomorrow));
  });

  it("pairs each city with the same industry set (state travels with the city)", () => {
    const combos = buildVolumeCombos({ cities: 2, industries: 3, offset: 0 });
    const houston = combos.filter((c) => c.city === VOLUME_MARKETS[0].city);
    expect(houston).toHaveLength(3);
    expect(houston.every((c) => c.state === VOLUME_MARKETS[0].state)).toBe(true);
  });

  it("clamps requested sizes to the available lists", () => {
    const combos = buildVolumeCombos({ cities: 999, industries: 999, offset: 0 });
    expect(combos).toHaveLength(VOLUME_MARKETS.length * VOLUME_INDUSTRIES.length);
  });

  it("clamps zero/negative sizes to at least one", () => {
    expect(buildVolumeCombos({ cities: 0, industries: 0, offset: 0 })).toHaveLength(1);
  });

  it("defaults to a 10 × 8 window sized for the 2,000 leads/day goal", () => {
    expect(buildVolumeCombos({ offset: 0 })).toHaveLength(80);
  });
});

describe("volumeDayNumber", () => {
  it("advances by one per UTC day and ignores the time of day", () => {
    const morning = volumeDayNumber(new Date("2026-08-02T00:30:00.000Z"));
    const night = volumeDayNumber(new Date("2026-08-02T23:59:00.000Z"));
    const nextDay = volumeDayNumber(new Date("2026-08-03T00:30:00.000Z"));
    expect(morning).toBe(night);
    expect(nextDay).toBe(morning + 1);
  });
});

/**
 * El techo de la meta de 2.000/día no eran las fuentes, era el catálogo de
 * mercados. Con 20 ciudades × 16 rubros había 320 combinaciones únicas contra
 * 2.400 turnos por ventana de dedupe (80/día × 30 días): cada combinación se
 * repetía ~7,5 veces y desde la segunda pasada rendía ~0 por diseño.
 */
describe("capacidad frente a la ventana de dedupe", () => {
  const TURNOS_POR_VENTANA = 80 * 30;

  it("hay más combinaciones únicas que turnos, para no repetir dentro de la ventana", () => {
    const combinaciones = VOLUME_MARKETS.length * VOLUME_INDUSTRIES.length;
    expect(combinaciones).toBeGreaterThanOrEqual(TURNOS_POR_VENTANA);
  });

  it("no hay ciudades duplicadas en el catálogo", () => {
    const claves = VOLUME_MARKETS.map((m) => `${m.city}|${m.state}`);
    expect(new Set(claves).size).toBe(claves.length);
  });

  // Cada subcuenta es un cliente distinto: si dos compartieran país y mercados
  // estaríamos vendiendo el mismo inventario dos veces.
  it("cada subcuenta captura en su propio país", () => {
    const paises = Object.values(WORKSPACE_CAPTURE_PROFILES).map((p) => p.country);
    expect(new Set(paises).size).toBe(paises.length);
  });

  it("cada perfil tiene mercados y rubros propios cargados", () => {
    for (const [slug, profile] of Object.entries(WORKSPACE_CAPTURE_PROFILES)) {
      expect(profile.markets.length, slug).toBeGreaterThan(0);
      expect(profile.industries.length, slug).toBeGreaterThan(0);
    }
  });
});
