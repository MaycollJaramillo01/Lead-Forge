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

  // Falsos positivos reales, encontrados corriendo el detector sobre el
  // padrón de licencias de Toronto (13.482 negocios activos con teléfono).
  it("no confunde la palabra inglesa 'spa' con el código de idioma español", () => {
    // "spa" es ISO 639-2 para español: solo cuenta dentro de la etiqueta
    // `language`, nunca dentro del nombre comercial.
    expect(findLatinoAudienceSignal("ELITE HEALTH SPA")).toBeNull();
    expect(findLatinoAudienceSignal("Four Seasons Spa Center")).toBeNull();
    expect(findLatinoAudienceSignal("Acme Corp", { language: "spa" }))
      .toBe("contenido público en español");
  });

  it("exige palabra completa, no subcadena", () => {
    expect(findLatinoAudienceSignal("BARBERIAN'S STEAK HOUSE")).toBeNull();
    expect(findLatinoAudienceSignal("KING BARBERIA")).toBe("nombre comercial en español: barberia");
  });

  it("ignora 'boutique', que es palabra francesa/inglesa de uso corriente", () => {
    expect(findLatinoAudienceSignal("PAUL'S BOUTIQUE")).toBeNull();
    expect(findLatinoAudienceSignal("Cheese Boutique")).toBeNull();
  });

  it("detecta plurales del mismo término", () => {
    expect(findLatinoAudienceSignal("Mudanzas Garcia")).toBe("nombre comercial en español: mudanza");
    // "LATIN" no es "latino": cae al término comercial, que es la evidencia real.
    expect(findLatinoAudienceSignal("MUNDIAL ENVIOS LATIN MARKET"))
      .toBe("nombre comercial en español: envios");
  });

  it("acepta una oferta latinoamericana explícita en los tags públicos", () => {
    expect(findLatinoAudienceSignal("El Patio", { cuisine: "mexican;regional" }))
      .toBe("oferta pública latinoamericana: mexican");
  });

  it("rotates four distinct markets per run", () => {
    const markets = marketsForSweep(new Date("2026-07-12T09:00:00Z"));
    expect(markets).toHaveLength(4);
    expect(new Set(markets.map((market) => `${market.city},${market.state}`)).size).toBe(4);
  });
});
