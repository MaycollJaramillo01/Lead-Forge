import { beforeEach, describe, expect, it, vi } from "vitest";

const { sql } = vi.hoisted(() => ({ sql: vi.fn() }));

vi.mock("@/lib/security/session", () => ({
  requireApprovedSession: vi.fn().mockResolvedValue({
    user: {
      id: "00000000-0000-4000-8000-000000000001",
      approved: true,
      role: "admin",
      workspaceId: "11111111-1111-4111-8111-111111111111",
    },
  }),
  getWorkspaceId: vi.fn().mockResolvedValue("11111111-1111-4111-8111-111111111111"),
  isAdminSession: () => true,
}));
vi.mock("@/lib/security/rate-limit", () => ({
  rateLimit: vi.fn().mockResolvedValue({ allowed: true, count: 1 }),
  clientIp: vi.fn().mockReturnValue("127.0.0.1"),
  rateLimitHeaders: vi.fn().mockReturnValue({}),
}));
vi.mock("@/lib/db", () => ({ getSql: () => sql }));

import { GET, POST } from "@/app/api/leads/export/route";

function queryText(): string {
  return sql.mock.calls
    .map(([query]) => Array.isArray(query) ? query.join("?") : String(query))
    .join("\n");
}

describe("GET /api/leads/export", () => {
  beforeEach(() => sql.mockReset());

  it("returns 10,000 rows with timing/count headers and no 5,000-row truncation", async () => {
    sql.mockResolvedValueOnce(Array.from({ length: 10_000 }, (_, index) => ({
      id: String(index + 1),
      name: `Company ${index + 1}`,
      country: "US",
      phone: `+1212555${String(index).padStart(4, "0")}`,
      phone_e164: `+1212555${String(index).padStart(4, "0")}`,
      email_verification_status: "unverified",
      dnc_status: "not_checked",
      opportunity_score: 75,
      pain_score: 60,
      priority: "high",
      pain_signals: ["Sin sitio web"],
      page_speed_issues: [],
      outreach_status: "not_contacted",
    })));

    const response = await GET(new Request(
      "http://localhost/api/leads/export?format=all&reserve=false&maxRows=10000",
    ));
    const csv = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("X-Export-Row-Count")).toBe("10000");
    expect(response.headers.get("Server-Timing")).toMatch(/^export;dur=/);
    expect(csv).toContain("Company 10000");
    expect(csv.split("\r\n")).toHaveLength(10_002);
  });

  it("never reserves leads through GET, even when reserve=true is requested", async () => {
    sql.mockResolvedValueOnce([{
      id: "1",
      name: "Acme",
      email: "owner@acme.test",
      email_verification_status: "verified",
      outreach_status: "not_contacted",
      pain_signals: [],
      page_speed_issues: [],
    }]);

    const response = await GET(new Request(
      "http://localhost/api/leads/export?format=email&reserve=true",
    ));

    expect(response.status).toBe(200);
    expect(queryText()).not.toContain("SET outreach_status = 'reserved'");
    expect(response.headers.get("X-Outreach-Batch-Id")).toBe("");
  });

  it("reserves campaign leads only through POST", async () => {
    sql
      // 1) libera reservas vencidas, 2) SELECT, 3) reserva, 4) export_history
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        id: "1",
        name: "Acme",
        email: "owner@acme.test",
        email_verification_status: "verified",
        outreach_status: "not_contacted",
        pain_signals: [],
        page_speed_issues: [],
      }])
      .mockResolvedValueOnce([{ id: "1" }]);

    const response = await POST(new Request(
      "http://localhost/api/leads/export?format=email",
      { method: "POST" },
    ));

    expect(response.status).toBe(200);
    expect(queryText()).toContain("SET outreach_status = 'reserved'");
    expect(response.headers.get("X-Outreach-Batch-Id")).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  // Reservar ocurre antes de entregar el CSV: si la descarga se corta, el lead
  // quedaba 'reserved' para siempre y solo un admin con el batchId lo liberaba.
  it("returns stale reservations to the pool before selecting", async () => {
    sql
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    await POST(new Request(
      "http://localhost/api/leads/export?format=email",
      { method: "POST" },
    ));

    const releaseQuery = String(
      (sql.mock.calls[0]?.[0] as TemplateStringsArray | undefined)?.join("?") ?? "",
    );
    expect(releaseQuery).toContain("outreach_status = 'not_contacted'");
    expect(releaseQuery).toContain("outreach_reserved_at <");
  });
});