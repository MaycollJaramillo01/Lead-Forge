import { afterEach, describe, expect, it, vi } from "vitest";
import { emailEligibility, emailEligibilitySql, gbEmailEnabled } from "@/lib/outreach/emailCompliance";

afterEach(() => vi.unstubAllEnvs());

describe("emailEligibility", () => {
  it("US: régimen opt-out, elegible sin más requisitos", () => {
    expect(emailEligibility({ country: "US", emailSourceUrl: null }))
      .toMatchObject({ allowed: true, basis: "can_spam_opt_out" });
  });

  it("CA: exige evidencia de publicación visible (CASL s.10(9)(b))", () => {
    expect(emailEligibility({ country: "CA", emailSourceUrl: "https://negocio.ca/contacto" }))
      .toMatchObject({ allowed: true, basis: "casl_implied_publication" });
    // Un email de Hunter u otra fuente derivada no tiene email_source_url:
    // no cumple la vía de publicación visible y queda excluido.
    expect(emailEligibility({ country: "CA", emailSourceUrl: null }).allowed).toBe(false);
    expect(emailEligibility({ country: "CA", emailSourceUrl: "  " }).allowed).toBe(false);
  });

  it("GB: bloqueado por defecto (sole traders cuentan como personas bajo PECR)", () => {
    expect(emailEligibility({ country: "GB", emailSourceUrl: "https://negocio.co.uk/contact" }).allowed).toBe(false);
  });

  it("GB: habilitado explícitamente sigue exigiendo publicación visible", () => {
    vi.stubEnv("EMAIL_COMPLIANCE_ALLOW_GB", "true");
    expect(emailEligibility({ country: "GB", emailSourceUrl: "https://negocio.co.uk/contact" }))
      .toMatchObject({ allowed: true, basis: "pecr_corporate" });
    expect(emailEligibility({ country: "GB", emailSourceUrl: null }).allowed).toBe(false);
  });

  it("país nulo se trata como US; país desconocido queda bloqueado", () => {
    expect(emailEligibility({ country: null, emailSourceUrl: null }).allowed).toBe(true);
    expect(emailEligibility({ country: "FR", emailSourceUrl: "https://x.fr" }).allowed).toBe(false);
  });
});

describe("emailEligibilitySql (espejo SQL de la misma regla)", () => {
  it("contiene las cuatro ramas de país y el requisito de email_source_url", () => {
    const sql = emailEligibilitySql("l");
    expect(sql).toContain("'US'");
    expect(sql).toContain("'CA'");
    expect(sql).toContain("'GB'");
    expect(sql).toContain("'ES'");
    expect(sql.match(/email_source_url/g)?.length).toBe(3); // CA, GB y ES, nunca US
  });

  it("refleja el flag de GB", () => {
    expect(emailEligibilitySql("l")).toContain("AND FALSE");
    vi.stubEnv("EMAIL_COMPLIANCE_ALLOW_GB", "true");
    expect(gbEmailEnabled()).toBe(true);
    expect(emailEligibilitySql("l")).toContain("AND TRUE");
  });
});
