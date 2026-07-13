import { describe, expect, it } from "vitest";
import {
  findLatinoSurnameSignal,
  marketsForSweep,
} from "@/lib/markets/latinoConstruction";

describe("latino construction targeting", () => {
  it("matches complete surname tokens and normalizes accents", () => {
    expect(findLatinoSurnameSignal("García & Sons Construction")).toBe("garcia");
    expect(findLatinoSurnameSignal("Hernandez Roofing LLC")).toBe("hernandez");
    expect(findLatinoSurnameSignal("Martinez Custom Homes")).toBe("martinez");
  });

  it("does not match a surname fragment or assert unrelated names", () => {
    expect(findLatinoSurnameSignal("Garciatech Builders")).toBeNull();
    expect(findLatinoSurnameSignal("Oak & Stone Construction")).toBeNull();
  });

  it("rotates four distinct markets per run", () => {
    const markets = marketsForSweep(new Date("2026-07-12T09:00:00Z"));
    expect(markets).toHaveLength(4);
    expect(new Set(markets.map((market) => `${market.city},${market.state}`)).size).toBe(4);
  });
});
