import { beforeEach, describe, expect, it, vi } from "vitest";

const WORKSPACE = "11111111-1111-4111-8111-111111111111";

const { send, rateLimit, requireApprovedSession } = vi.hoisted(() => ({
  send: vi.fn(),
  rateLimit: vi.fn(),
  requireApprovedSession: vi.fn(),
}));

vi.mock("@/lib/inngest/client", () => ({ inngest: { send } }));
vi.mock("@/lib/security/rate-limit", () => ({ rateLimit }));
vi.mock("@/lib/security/session", () => ({ requireApprovedSession }));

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
      user: { id: "user-1", approved: true, workspaceId: WORKSPACE },
    });
  });

  // El lote es de la subcuenta activa: sin workspaceId en el evento, la función
  // de Inngest reparte el presupuesto de Hunter entre todas las subcuentas.
  it("sends the active workspace with the batch event", async () => {
    const response = await POST(request({ limit: 500 }));
    const body = await response.json();

    expect(response.status).toBe(202);
    expect(body.workspaceId).toBe(WORKSPACE);
    expect(send).toHaveBeenCalledWith({
      name: "email/enrichment.batch.requested",
      data: { limit: 500, workspaceId: WORKSPACE, requestedBy: "user-1" },
    });
  });

  it("defaults the batch size to 200", async () => {
    await POST(request({}));

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ limit: 200 }) }),
    );
  });

  it("refuses a session without workspace instead of enriching every subaccount", async () => {
    requireApprovedSession.mockResolvedValueOnce({ user: { id: "user-1", approved: true } });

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
