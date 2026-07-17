import { describe, expect, it } from "vitest";
import {
  findLatinoAudienceSignal,
  marketsForSweep,
} from "@/lib/markets/latinoConstruction";

describe("latino construction targeting", () => {
  it("matches explicit public audience and Spanish-language signals", () => {
    expect(findLatinoAudienceSignal("Contratistas Latinos LLC")).toBe("señal pública: latino");
    expect(findLatinoAudienceSignal("ABC Builders", { "description:es": "Hablamos español" }))
      .toBe("señal pública: hablamos espanol");
    expect(findLatinoAudienceSignal("Remodelación del Sol")).toBe("nombre comercial en español: remodelacion");
  });

  it("does not infer ethnicity from a surname or an unrelated name", () => {
    expect(findLatinoAudienceSignal("Garcia & Sons Construction")).toBeNull();
    expect(findLatinoAudienceSignal("Oak & Stone Construction")).toBeNull();
  });

  it("rotates four distinct markets per run", () => {
    const markets = marketsForSweep(new Date("2026-07-12T09:00:00Z"));
    expect(markets).toHaveLength(4);
    expect(new Set(markets.map((market) => `${market.city},${market.state}`)).size).toBe(4);
  });
});
