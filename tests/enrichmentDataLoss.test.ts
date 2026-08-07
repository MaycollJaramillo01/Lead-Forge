import { beforeEach, describe, expect, it, vi } from "vitest";

const WS = "11111111-1111-4111-8111-111111111111";

const { sql, runAudit, findEmail, verifyEmailMinimum } = vi.hoisted(() => ({
  sql: vi.fn(),
  runAudit: vi.fn(),
  findEmail: vi.fn(),
  verifyEmailMinimum: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ getSql: () => sql }));
vi.mock("@/lib/audit", () => ({ runAudit }));
vi.mock("@/lib/providers/hunter", () => ({ findEmail }));
vi.mock("@/lib/contact/email-verification", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/contact/email-verification")>()),
  verifyEmailMinimum,
}));

import { enrichLeadById } from "@/lib/lead-enrichment";

function updateQuery(): string {
  const call = sql.mock.calls.find(([parts]) =>
    Array.isArray(parts) && parts.join("?").includes("UPDATE leads SET"),
  );
  return (call?.[0] as TemplateStringsArray | undefined)?.join("?") ?? "";
}

/**
 * El cron de reposición de Smartlead llama a enrichLeadById cada 10 minutos.
 * Cuando cada campo se escribía directo, una corrida que no encontraba nada
 * (sin crédito de Hunter, PageSpeed caído, timeout) BORRABA el owner_email que
 * costó un crédito hace un mes. La pérdida se aplicaba sola, en bucle.
 */
describe("re-enrichment never erases what it failed to fetch", () => {
  beforeEach(() => {
    sql.mockReset();
    runAudit.mockReset();
    findEmail.mockReset();
    verifyEmailMinimum.mockReset();
  });

  it("preserves stored contact data when the providers come back empty", async () => {
    sql
      .mockResolvedValueOnce([{                 // SELECT del lead
        id: "1",
        name: "Acme Roofing",
        website: "https://acme.example",
        owner_email: "owner@acme.example",
        enrichment_status: "pending",
      }])
      .mockResolvedValueOnce([{ id: "1" }])     // claim
      .mockResolvedValueOnce([]);               // UPDATE final

    // Nada encontrado: la web no responde y Hunter no devuelve email.
    runAudit.mockResolvedValue({
      hasWebsite: true,
      httpStatus: null,
      hasHttps: false,
      isMobileFriendly: null,
      perfScore: null,
      seoScore: null,
      accessibilityScore: null,
      lcpMs: null,
      cls: null,
      inpMs: null,
      inCrux: false,
      techStack: null,
      socialProfiles: {},
      publicPhone: null,
      auditSource: "cheerio",
    });
    findEmail.mockResolvedValue(null);

    await enrichLeadById("1", true, WS);

    const query = updateQuery();
    expect(query).toContain("owner_email = COALESCE(");
    expect(query).toContain("owner_name = COALESCE(");
    expect(query).toContain("email_confidence = COALESCE(");
    expect(query).toContain("page_speed_score = COALESCE(");
    expect(query).toContain("has_ssl = COALESCE(");
    // Y nunca la forma que borraba: `owner_email = $n,` a secas.
    expect(query).not.toMatch(/owner_email = \?,/);
  });

  it("keeps a previous verification timestamp instead of nulling it", async () => {
    sql
      .mockResolvedValueOnce([{ id: "1", name: "Acme", enrichment_status: "pending" }])
      .mockResolvedValueOnce([{ id: "1" }])
      .mockResolvedValueOnce([]);
    findEmail.mockResolvedValue(null);

    await enrichLeadById("1", true, WS);

    const query = updateQuery();
    expect(query).toContain("ELSE email_verified_at");
    expect(query).not.toMatch(/email_verified_at = \?,/);
  });

  it("still refuses to touch a lead from another subaccount", async () => {
    sql.mockResolvedValueOnce([]);

    await expect(enrichLeadById("1", true, WS)).rejects.toThrow("Lead not found");
  });
});
