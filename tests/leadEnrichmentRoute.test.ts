import { beforeEach, describe, expect, it, vi } from "vitest";

const { sql, enrichLeadById } = vi.hoisted(() => ({
  sql: vi.fn(),
  enrichLeadById: vi.fn(),
}));

const WS = "11111111-1111-4111-8111-111111111111";
vi.mock("@/auth", () => ({
  auth: vi.fn().mockResolvedValue({
    user: {
      id: "00000000-0000-4000-8000-000000000001",
      email: "admin@example.com",
      approved: true,
      role: "admin",
      workspaceId: "11111111-1111-4111-8111-111111111111",
    },
  }),
}));
vi.mock("@/lib/db", () => ({ getSql: () => sql }));
vi.mock("@/lib/lead-enrichment", () => ({ enrichLeadById }));

import { POST } from "@/app/api/leads/enrich/route";

const taskId = "9c608cf6-b580-4cbe-9e7e-4db0b30586fd";

function request(body: Record<string, unknown>) {
  return new Request("http://localhost/api/leads/enrich", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function enrichedLead(id: string) {
  return {
    id,
    name: `Lead ${id}`,
    page_speed_issues: [],
    tech_stack: [],
    social_profiles: {},
    pain_score: 75,
    pain_signals: ["Web lenta"],
    recommended_service: "Optimización web",
    priority: "critical",
    enriched_at: new Date("2026-07-20T12:00:00Z"),
    enrichment_status: "completed",
  };
}

describe("POST /api/leads/enrich by task", () => {
  beforeEach(() => {
    sql.mockReset();
    enrichLeadById.mockReset();
  });

  it("selects and enriches a quota-safe top five from a saved task", async () => {
    sql.mockResolvedValueOnce([{ id: "101" }, { id: "102" }]);
    enrichLeadById.mockImplementation(async (id: string) => enrichedLead(id));

    const response = await POST(request({ taskId, limit: 5, minOpportunityScore: 70 }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(enrichLeadById).toHaveBeenCalledTimes(2);
    // La subcuenta debe llegar al enriquecimiento: sin este argumento la ruta
    // enriquecía leads de cualquier workspace.
    expect(enrichLeadById).toHaveBeenNthCalledWith(1, "101", false, WS);
    expect(body.selection).toEqual({
      taskId,
      requested: 5,
      selected: 2,
      minOpportunityScore: 70,
    });
    expect(body.enriched).toBe(2);
    expect(body.failed).toBe(0);
  });

  it("returns a successful empty result when the task has no 70+ candidates", async () => {
    sql.mockResolvedValueOnce([]);

    const response = await POST(request({ taskId }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.selection.selected).toBe(0);
    expect(body.leads).toEqual([]);
    expect(enrichLeadById).not.toHaveBeenCalled();
  });

  it("rejects task enrichment limits above the server cap", async () => {
    const response = await POST(request({ taskId, limit: 11 }));
    expect(response.status).toBe(400);
    expect(sql).not.toHaveBeenCalled();
  });
});
