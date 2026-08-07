import { beforeEach, describe, expect, it, vi } from "vitest";

const WORKSPACE = "11111111-1111-4111-8111-111111111111";

const { send, rateLimit, requireApprovedSession, getWorkspaceId } = vi.hoisted(() => ({
  send: vi.fn(),
  rateLimit: vi.fn(),
  requireApprovedSession: vi.fn(),
  getWorkspaceId: vi.fn(),
}));

vi.mock("@/lib/inngest/client", () => ({ inngest: { send } }));
vi.mock("@/lib/security/rate-limit", () => ({ rateLimit }));
vi.mock("@/lib/security/session", () => ({
  requireApprovedSession,
  getWorkspaceId,
  isAdminSession: (session: { user?: { role?: string } }) => session.user?.role === "admin",
}));

import { POST } from "@/app/api/leads/enrich-email-batch/route";

function request(body: unknown) {
  return new Request("http://localhost/api/leads/enrich-email-batch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/leads/enrich-email-batch", () => {
  beforeEach(() => {
    send.mockReset().mockResolvedValue({ ids: ["evt-1"] });
    rateLimit.mockReset().mockResolvedValue({ allowed: true });
    requireApprovedSession.mockReset().mockResolvedValue({
      user: { id: "user-1", approved: true, role: "admin", workspaceId: WORKSPACE },
    });
    getWorkspaceId.mockReset().mockResolvedValue(WORKSPACE);
  });

  // El lote es de agencia por decisión de producto: el evento sale SIN
  // workspaceId para que runEmailEnrichmentBatch recorra todas las subcuentas
  // y reparta el presupuesto de Hunter, que es uno solo. Solo un admin puede
  // dispararlo: gasta cuota de clientes a los que el usuario no pertenece.
  it("queues a batch for every workspace, not just the active one", async () => {
    const response = await POST(request({ limit: 500 }));
    const body = await response.json();

    expect(response.status).toBe(202);
    expect(body.scope).toBe("all_workspaces");
    expect(send).toHaveBeenCalledWith({
      name: "email/enrichment.batch.requested",
      data: { limit: 500, requestedBy: "user-1" },
    });
  });

  it("defaults the batch size to 200", async () => {
    await POST(request({}));

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ limit: 200 }) }),
    );
  });

  it("runs for an admin session without an active workspace", async () => {
    requireApprovedSession.mockResolvedValueOnce({
      user: { id: "user-1", approved: true, role: "admin" },
    });
    getWorkspaceId.mockResolvedValueOnce(null);

    const response = await POST(request({ limit: 200 }));

    expect(response.status).toBe(202);
    expect(send).toHaveBeenCalledTimes(1);
  });

  // Antes cualquier usuario aprobado disparaba el lote de agencia y quemaba
  // presupuesto de Hunter de subcuentas ajenas.
  it("scopes a non-admin to their own workspace instead of the whole agency", async () => {
    requireApprovedSession.mockResolvedValueOnce({
      user: { id: "user-2", approved: true, role: "user", workspaceId: WORKSPACE },
    });

    const response = await POST(request({ limit: 200 }));
    const body = await response.json();

    expect(response.status).toBe(202);
    expect(body.scope).toBe("single_workspace");
    expect(send).toHaveBeenCalledWith({
      name: "email/enrichment.batch.requested",
      data: { limit: 200, workspaceId: WORKSPACE, requestedBy: "user-2" },
    });
  });

  it("rejects a non-admin with no workspace to scope to", async () => {
    requireApprovedSession.mockResolvedValueOnce({
      user: { id: "user-2", approved: true, role: "user" },
    });
    getWorkspaceId.mockResolvedValueOnce(null);

    const response = await POST(request({ limit: 200 }));

    expect(response.status).toBe(403);
    expect(send).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated requests", async () => {
    requireApprovedSession.mockResolvedValueOnce(null);

    const response = await POST(request({ limit: 200 }));

    expect(response.status).toBe(401);
    expect(send).not.toHaveBeenCalled();
  });

  it("rejects a limit above the per-run cap", async () => {
    const response = await POST(request({ limit: 501 }));

    expect(response.status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });
});
