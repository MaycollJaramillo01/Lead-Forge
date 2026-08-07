import { beforeEach, describe, expect, it, vi } from "vitest";

const WS = "11111111-1111-4111-8111-111111111111";

const { sql, enqueueScrapeTask, getDefaultWorkspaceId } = vi.hoisted(() => ({
  sql: vi.fn(),
  enqueueScrapeTask: vi.fn(),
  getDefaultWorkspaceId: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ getSql: () => sql }));
vi.mock("@/lib/tasks/service", () => ({ enqueueScrapeTask }));
vi.mock("@/lib/workspaces", () => ({ getDefaultWorkspaceId }));

import { enqueueVolumeBatch } from "@/lib/inngest/functions/runVolumeBatch";

/**
 * enqueueScrapeTask deja la fila en status 'error' y relanza cuando no puede
 * entregar el evento a Inngest. El chequeo de idempotencia no filtraba por
 * status, así que al reintentar el step encontraba esa fila, la daba por
 * encolada y esa combinación se perdía por el resto del día — con el cron
 * corriendo pero rindiendo cero.
 */
describe("volume batch idempotency", () => {
  beforeEach(() => {
    sql.mockReset().mockResolvedValue([]);
    enqueueScrapeTask.mockReset().mockResolvedValue("task-1");
    getDefaultWorkspaceId.mockReset().mockResolvedValue(WS);
  });

  it("does not count an errored task as already enqueued", async () => {
    await enqueueVolumeBatch(new Date("2026-08-06T00:00:00.000Z"));

    const check = (sql.mock.calls[0]?.[0] as TemplateStringsArray).join("?");
    expect(check).toContain("<> 'error'");
  });

  // dailyNicheKey/volumeBatchKey se aceptan desde /api/campaigns: sin filtro de
  // subcuenta, un usuario de otro workspace puede crear una tarea con la clave
  // del día y bloquear esa combinación para el cron.
  it("only considers tasks from the same subaccount and tags what it enqueues", async () => {
    await enqueueVolumeBatch(new Date("2026-08-06T00:00:00.000Z"));

    const check = (sql.mock.calls[0]?.[0] as TemplateStringsArray).join("?");
    expect(check).toContain("workspace_id =");
    expect(enqueueScrapeTask).toHaveBeenCalledWith(
      expect.objectContaining({ workspaceId: WS }),
    );
  });

  it("skips combinations that really are already queued", async () => {
    sql.mockResolvedValue([{ id: "existing" }]);

    const result = await enqueueVolumeBatch(new Date("2026-08-06T00:00:00.000Z"));

    expect(result.enqueued).toBe(0);
    expect(result.duplicates).toBe(result.total);
    expect(enqueueScrapeTask).not.toHaveBeenCalled();
  });
});
