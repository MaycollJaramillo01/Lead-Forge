import { beforeEach, describe, expect, it, vi } from "vitest";

const { sql } = vi.hoisted(() => ({ sql: vi.fn() }));

vi.mock("@/auth", () => ({
  auth: vi.fn().mockResolvedValue({ user: { id: "test-user" } }),
}));
vi.mock("@/lib/db", () => ({ getSql: () => sql }));

import { GET } from "@/app/api/leads/export/route";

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
});
