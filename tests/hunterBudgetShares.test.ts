import { describe, expect, it } from "vitest";
import { splitHunterShares, type WorkspaceShare } from "@/lib/budget/hunter";

// El reparto pedido: Cluster 30%, Test1 40%, el resto se lleva lo que queda.
const AGENCY: WorkspaceShare[] = [
  { id: "cluster", name: "Cluster", share: 0.3 },
  { id: "test1", name: "Test1", share: 0.4 },
  { id: "otra", name: "Otra", share: null },
];

const capOf = (id: string, total: number) =>
  splitHunterShares(AGENCY, total).find((allocation) => allocation.id === id)!;

describe("splitHunterShares", () => {
  it("gives each subaccount its configured slice of the monthly budget", () => {
    expect(capOf("cluster", 2000).cap).toBe(600);
    expect(capOf("test1", 2000).cap).toBe(800);
    expect(capOf("otra", 2000).cap).toBe(600);
  });

  it("never hands out more than the budget", () => {
    const total = 2000;
    const handed = splitHunterShares(AGENCY, total)
      .reduce((sum, allocation) => sum + allocation.cap, 0);

    expect(handed).toBeLessThanOrEqual(total);
  });

  it("splits the leftover evenly across every unconfigured subaccount", () => {
    const allocations = splitHunterShares(
      [
        { id: "cluster", name: "Cluster", share: 0.3 },
        { id: "a", name: "A", share: null },
        { id: "b", name: "B", share: null },
      ],
      1000,
    );

    expect(allocations.map((allocation) => allocation.cap)).toEqual([300, 350, 350]);
  });

  // Sobregirar cuesta plata real: una configuración inválida se paga con menos
  // cuota para todos, nunca con una factura más alta que el presupuesto.
  it("scales shares down instead of overspending when they sum above 100%", () => {
    const allocations = splitHunterShares(
      [
        { id: "a", name: "A", share: 0.8 },
        { id: "b", name: "B", share: 0.8 },
      ],
      1000,
    );

    expect(allocations.map((allocation) => allocation.cap)).toEqual([500, 500]);
    expect(allocations.reduce((sum, a) => sum + a.cap, 0)).toBeLessThanOrEqual(1000);
  });

  it("leaves nothing for unconfigured subaccounts when the explicit shares fill the budget", () => {
    const allocations = splitHunterShares(
      [
        { id: "a", name: "A", share: 1 },
        { id: "b", name: "B", share: null },
      ],
      1000,
    );

    expect(allocations.find((allocation) => allocation.id === "b")!.cap).toBe(0);
  });

  it("splits a run limit with the same rule as the monthly budget", () => {
    expect(capOf("cluster", 500).cap).toBe(150);
    expect(capOf("test1", 500).cap).toBe(200);
    expect(capOf("otra", 500).cap).toBe(150);
  });

  it("returns nothing when there are no workspaces", () => {
    expect(splitHunterShares([], 1000)).toEqual([]);
  });
});
