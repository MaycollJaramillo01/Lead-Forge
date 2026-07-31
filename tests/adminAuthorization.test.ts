import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, sql } = vi.hoisted(() => ({
  auth: vi.fn(),
  sql: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/db", () => ({ getSql: () => sql }));

import { GET as listUsers } from "@/app/api/admin/users/route";
import { POST as importDnc } from "@/app/api/leads/dnc/route";

describe("admin-only operations", () => {
  beforeEach(() => {
    auth.mockReset().mockResolvedValue({
      user: {
        id: "00000000-0000-4000-8000-000000000001",
        approved: true,
        role: "user",
      },
    });
    sql.mockReset();
  });

  it("blocks a regular approved user from listing users", async () => {
    const response = await listUsers();

    expect(response.status).toBe(403);
    expect(sql).not.toHaveBeenCalled();
  });

  it("blocks a regular approved user from importing DNC results", async () => {
    const response = await importDnc(new Request("http://localhost/api/leads/dnc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: "test", results: [] }),
    }));

    expect(response.status).toBe(403);
    expect(sql).not.toHaveBeenCalled();
  });
});
