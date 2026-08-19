import { beforeEach, describe, expect, it, vi } from "vitest";

const { sql } = vi.hoisted(() => ({ sql: vi.fn() }));
vi.mock("@/lib/db", () => ({ getSql: () => sql }));

import { withinDailyBudget } from "@/lib/usage/log";

/**
 * BUDGET_GOOGLE_PLACES_MONTHLY son 900 llamadas, justo debajo del cupo
 * gratuito de 1.000. Sin tope diario, el refuerzo de Places se come el mes
 * entero el primer día y deja 29 días sin cobertura de oficios.
 */
describe("withinDailyBudget: tope por defecto", () => {
  beforeEach(() => {
    sql.mockReset();
    delete process.env.BUDGET_TEST_DAILY;
  });

  it("aplica el tope del código cuando la variable no está puesta", async () => {
    sql.mockResolvedValue([{ used: 30 }]);
    expect(await withinDailyBudget("google_places", "BUDGET_TEST_DAILY", 30)).toBe(false);

    sql.mockResolvedValue([{ used: 29 }]);
    expect(await withinDailyBudget("google_places", "BUDGET_TEST_DAILY", 30)).toBe(true);
  });

  it("la variable de entorno gana sobre el tope del código", async () => {
    process.env.BUDGET_TEST_DAILY = "100";
    sql.mockResolvedValue([{ used: 50 }]);
    expect(await withinDailyBudget("google_places", "BUDGET_TEST_DAILY", 30)).toBe(true);
  });

  // Sin defaultCap el comportamiento previo se conserva: sin variable, sin tope.
  it("sin tope por defecto y sin variable, no limita (como antes)", async () => {
    expect(await withinDailyBudget("geoapify", "BUDGET_TEST_DAILY")).toBe(true);
    expect(sql).not.toHaveBeenCalled();
  });
});
