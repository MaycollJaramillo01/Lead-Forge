import { beforeEach, describe, expect, it, vi } from "vitest";

const WS = "11111111-1111-4111-8111-111111111111";
const WS_UK = "22222222-2222-4222-8222-222222222222";
const WS_MAO = "33333333-3333-4333-8333-333333333333";
const WS_NUEVA = "44444444-4444-4444-8444-444444444444";

const { sql, enqueueScrapeTask, listWorkspaces } = vi.hoisted(() => ({
  sql: vi.fn(),
  enqueueScrapeTask: vi.fn(),
  listWorkspaces: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ getSql: () => sql }));
vi.mock("@/lib/tasks/service", () => ({ enqueueScrapeTask }));
vi.mock("@/lib/workspaces", () => ({ listWorkspaces }));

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
    listWorkspaces.mockReset().mockResolvedValue([
      { id: WS, name: "Cluster", slug: "cluster" },
      { id: WS_UK, name: "FDS.UK", slug: "fds-uk" },
      { id: WS_MAO, name: "MAO AGENCY", slug: "mao-agency" },
    ]);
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

  /**
   * El barrido resolvía UNA subcuenta (`getDefaultWorkspaceId`), así que las
   * 2.000 capturas diarias caían todas en Cluster: medido el 2026-08-18,
   * 20.461 leads en 7 días contra 2 de FDS.UK y 0 de MAO AGENCY.
   */
  it("encola para las tres subcuentas, cada una en su país", async () => {
    const result = await enqueueVolumeBatch(new Date("2026-08-06T00:00:00.000Z"));

    expect(result.workspaces.map((w) => w.slug).sort()).toEqual([
      "cluster", "fds-uk", "mao-agency",
    ]);
    for (const [slug, country] of [["cluster", "US"], ["fds-uk", "GB"], ["mao-agency", "ES"]]) {
      const run = result.workspaces.find((w) => w.slug === slug)!;
      expect(run.country).toBe(country);
      expect(run.enqueued).toBeGreaterThan(0);
    }
    const workspaceIds = new Set(
      enqueueScrapeTask.mock.calls.map((call) => (call[0] as { workspaceId: string }).workspaceId),
    );
    expect(workspaceIds).toEqual(new Set([WS, WS_UK, WS_MAO]));
  });

  // Una subcuenta nueva no hereda los mercados de otro cliente sin que alguien
  // lo decida — pero la omisión tiene que ser visible, no silenciosa.
  it("informa las subcuentas sin perfil en vez de capturarles a ciegas", async () => {
    listWorkspaces.mockResolvedValue([
      { id: WS, name: "Cluster", slug: "cluster" },
      { id: WS_NUEVA, name: "Cliente nuevo", slug: "cliente-nuevo" },
    ]);

    const result = await enqueueVolumeBatch(new Date("2026-08-06T00:00:00.000Z"));

    expect(result.skipped).toEqual(["cliente-nuevo"]);
    expect(
      enqueueScrapeTask.mock.calls.every((call) => (call[0] as { workspaceId: string }).workspaceId === WS),
    ).toBe(true);
  });

  // España no lleva provincia: varios nombres provinciales en OSM son bilingües
  // ("Alacant / Alicante") y un state inexistente deja el área vacía → 0 leads.
  it("no manda un state vacío a una ciudad sin provincia", async () => {
    await enqueueVolumeBatch(new Date("2026-08-06T00:00:00.000Z"));

    const spain = enqueueScrapeTask.mock.calls
      .map((call) => call[0] as { country: string; state?: string })
      .filter((task) => task.country === "ES");
    expect(spain.length).toBeGreaterThan(0);
    expect(spain.every((task) => task.state === undefined)).toBe(true);
  });
});
