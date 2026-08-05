import { describe, expect, it } from "vitest";
import { buildOverpassQL, parseOverpassResponse } from "@/lib/providers/overpass";
import { normalizePhone, normalizeZip } from "@/lib/normalize";
import { resolveLeadTimeZone, toE164 } from "@/lib/outreach/channel";
import { emailEligibility, emailEligibilitySql } from "@/lib/outreach/emailCompliance";
import { isSmallBusinessLead } from "@/lib/markets/chains";
import { getIndustry } from "@/lib/industry/map";
import { createCampaignSchema } from "@/lib/validation";

describe("España: normalización", () => {
  it("conserva el cero inicial del código postal (08001, no 8001)", () => {
    expect(normalizeZip("08001", "ES")).toBe("08001");
    expect(normalizeZip("29001", "ES")).toBe("29001");
  });

  it("parsea fijos y móviles españoles a E.164", () => {
    expect(normalizePhone("952 22 33 44", "ES")).toBe("+34952223344");
    expect(normalizePhone("+34 600 123 456", "ES")).toBe("+34600123456");
  });

  it("toE164 usa ES como fallback: con el de EE. UU. un fijo de 9 dígitos se perdía", () => {
    expect(toE164("952 22 33 44", "ES")).toBe("+34952223344");
    expect(toE164("952 22 33 44", "US")).toBeNull();
  });
});

describe("España: zona horaria", () => {
  it("resuelve la península a Europe/Madrid y Canarias a Atlantic/Canary", () => {
    expect(resolveLeadTimeZone("ES", "Málaga")).toBe("Europe/Madrid");
    expect(resolveLeadTimeZone("ES", "Illes Balears")).toBe("Europe/Madrid");
    expect(resolveLeadTimeZone("ES", "Las Palmas")).toBe("Atlantic/Canary");
    expect(resolveLeadTimeZone("ES", "Santa Cruz de Tenerife")).toBe("Atlantic/Canary");
  });

  it("las coordenadas mandan sobre la provincia", () => {
    expect(resolveLeadTimeZone("ES", "Málaga", 28.1, -15.4)).toBe("Atlantic/Canary");
  });
});

describe("España: consulta Overpass", () => {
  it("acota el país por ISO3166-1 y la provincia por nombre", () => {
    const ql = buildOverpassQL("hotels", {
      industry: "hotels", city: "Málaga", state: "Málaga", country: "ES",
    });
    expect(ql).toContain('area["ISO3166-1"="ES"]["admin_level"="2"]->.country;');
    expect(ql).toContain('node["tourism"="hotel"]');
  });

  it("campings consulta camp_site y caravan_site", () => {
    const ql = buildOverpassQL("campings", { industry: "campings", city: "Tarragona", country: "ES" });
    expect(ql).toContain('["tourism"="camp_site"]');
    expect(ql).toContain('["tourism"="caravan_site"]');
  });
});

describe("España: nichos de hospitalidad", () => {
  const elements = (tags: Record<string, string>) => ({
    elements: [{ type: "node" as const, id: 1, lat: 36.7, lon: -4.4, tags }],
  });

  it("un tourism=hotel llamado 'Hostal' cae en hostales, no se descarta", () => {
    const leads = parseOverpassResponse(elements({ name: "Hostal Rosa", tourism: "hotel" }), "hostales", "ES");
    expect(leads).toHaveLength(1);
    expect(leads[0].business_name).toBe("Hostal Rosa");
  });

  it("plegado de acentos: 'Pensión Ana' entra en hostales", () => {
    // Con comparación cruda "pensión" no contiene "pension" y se caía el lead.
    const leads = parseOverpassResponse(elements({ name: "Pensión Ana", tourism: "hotel" }), "hostales", "ES");
    expect(leads).toHaveLength(1);
  });

  it("un hotel corriente NO se cuela en hostales por el tag amplio", () => {
    const leads = parseOverpassResponse(elements({ name: "Hotel Miramar", tourism: "hotel" }), "hostales", "ES");
    expect(leads).toHaveLength(0);
  });

  it("resorts capta 'Resort & Spa' y balnearios sobre tourism=hotel", () => {
    expect(parseOverpassResponse(elements({ name: "Marbella Resort & Spa", tourism: "hotel" }), "resorts", "ES")).toHaveLength(1);
    expect(parseOverpassResponse(elements({ name: "Balneario de Archena", tourism: "hotel" }), "resorts", "ES")).toHaveLength(1);
    expect(parseOverpassResponse(elements({ name: "Hotel Miramar", tourism: "hotel" }), "resorts", "ES")).toHaveLength(0);
  });

  it("los cuatro nichos existen con su NAICS", () => {
    for (const slug of ["hotels", "hostales", "campings", "resorts"]) {
      expect(getIndustry(slug), slug).toBeDefined();
      expect(getIndustry(slug)!.naics).toMatch(/^\d{6}$/);
    }
  });
});

describe("España: cadenas y franquicias", () => {
  const lead = (business_name: string, extra: Record<string, unknown> = {}) =>
    ({ business_name, website: "", raw_tags: {}, ...extra }) as Parameters<typeof isSmallBusinessLead>[0];

  it("descarta las cadenas hoteleras que operan en España", () => {
    for (const name of [
      "Meliá Costa del Sol", "Barceló Málaga", "NH Collection Madrid Suecia",
      "Hotel Riu Palace Tenerife", "Iberostar Selection Marbella",
      "Eurostars Gran Vía", "Vincci Posada del Patio", "Parador de Ronda",
      "AC Hotels Málaga Palacio", "Ibis Budget Barcelona", "H10 Andalucía Plaza",
      // Orden español "Hotel <Marca>": estos se colaban en la captura real.
      "Hotel Senator Marbella Spa", "Hotel Occidental Torremolinos",
      "Hotel NH Málaga", "Hotel Meliá Costa del Sol",
    ]) {
      expect(isSmallBusinessLead(lead(name)), name).toBe(false);
    }
  });

  it("descarta por el tag brand de OSM aunque el nombre no esté en la lista", () => {
    expect(isSmallBusinessLead(lead("Marca Nueva Hotels", { raw_tags: { brand: "Marca Nueva" } }))).toBe(false);
  });

  it("conserva el alojamiento independiente", () => {
    for (const name of [
      "Hostal Rosa", "Camping Playa Tropicana", "Pensión La Marina",
      "Hotel Rural Casa Grande", "Apartamentos Sol y Mar",
    ]) {
      expect(isSmallBusinessLead(lead(name)), name).toBe(true);
    }
  });

  it("no arrastra PyMEs cuyo nombre contiene una palabra corriente de marca", () => {
    // Las entradas acotadas ("parador de", "hoteles cordial", "nh hotels")
    // existen justamente para que estos sigan siendo leads válidos.
    for (const name of ["NH Roofing", "El Parador Cafe", "Cordial Plumbing", "Camping El Riu"]) {
      expect(isSmallBusinessLead(lead(name)), name).toBe(true);
    }
  });

  it("no marca como cadena a las PyMEs de EE. UU. que comparten nombre con una marca hotelera", () => {
    // Casos reales de los 84k leads ya capturados: "Four Seasons" es un nombre
    // corrientísimo de PyME (climatización, techos, jardinería) y "ibis" es un
    // ave. Por eso la lista lleva "four seasons hotel" y "hotel ibis".
    for (const name of [
      "Four Seasons Nails", "Four Seasons Electric", "All Four Seasons Roofing Co",
      "Four Seasons Sunrooms & Windows", "Pullman Joe Roofing Construction",
      "Scarlet Ibis Family Restaurant", "Proper Sandos", "Silken Lum Beauty Bar",
    ]) {
      expect(isSmallBusinessLead(lead(name)), name).toBe(true);
    }
    // Y las propiedades hoteleras de esas mismas marcas sí se descartan.
    expect(isSmallBusinessLead(lead("Four Seasons Hotel Madrid"))).toBe(false);
    expect(isSmallBusinessLead(lead("Hotel Ibis Barcelona Centro"))).toBe(false);
  });
});

describe("España: validación de campaña", () => {
  it("acepta una campaña española por ciudad y provincia", () => {
    expect(createCampaignSchema.safeParse({
      industry: "hotels", country: "ES", city: "Málaga", state: "Málaga",
    }).success).toBe(true);
  });

  it("acepta un CP válido y rechaza los que no existen", () => {
    expect(createCampaignSchema.safeParse({ industry: "campings", country: "ES", city: "Tarragona", zip: "43001" }).success).toBe(true);
    expect(createCampaignSchema.safeParse({ industry: "campings", country: "ES", city: "Tarragona", zip: "00123" }).success).toBe(false);
    expect(createCampaignSchema.safeParse({ industry: "campings", country: "ES", city: "Tarragona", zip: "99999" }).success).toBe(false);
  });
});

describe("España: compliance de email (LSSI art. 21 + RGPD)", () => {
  it("bloquea el email español por defecto, aunque esté publicado", () => {
    expect(emailEligibility({ country: "ES", emailSourceUrl: "https://hostal.es/contacto" }))
      .toMatchObject({ allowed: false, basis: "blocked" });
  });

  it("habilitado explícitamente sigue exigiendo publicación visible", () => {
    process.env.EMAIL_COMPLIANCE_ALLOW_ES = "true";
    try {
      expect(emailEligibility({ country: "ES", emailSourceUrl: "https://hostal.es/contacto" }))
        .toMatchObject({ allowed: true, basis: "lssi_published" });
      expect(emailEligibility({ country: "ES", emailSourceUrl: null }).allowed).toBe(false);
      expect(emailEligibilitySql("l")).toContain("'ES'");
    } finally {
      delete process.env.EMAIL_COMPLIANCE_ALLOW_ES;
    }
  });
});
