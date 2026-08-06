import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSql, send, getDefaultWorkspaceId } = vi.hoisted(() => ({
  getSql: vi.fn(),
  send: vi.fn(),
  getDefaultWorkspaceId: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ getSql }));
vi.mock("@/lib/inngest/client", () => ({ inngest: { send } }));
vi.mock("@/lib/workspaces", () => ({ getDefaultWorkspaceId }));

const CLUSTER = "a50d0957-797b-430f-a478-f41cd0d2af26";

import { enqueueScrapeTask } from "@/lib/tasks/service";

describe("scrape task service configuration", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    getSql.mockReset();
    send.mockReset();
    getDefaultWorkspaceId.mockReset().mockResolvedValue(CLUSTER);
  });

  it("fails cleanly before inserting when deployed without Inngest keys", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("INNGEST_EVENT_KEY", "");
    vi.stubEnv("INNGEST_SIGNING_KEY", "");

    await expect(enqueueScrapeTask({
      provider: "overpass",
      industry: "roofing",
      city: "Dallas",
      state: "TX",
    })).rejects.toThrow("La cola de búsquedas no está configurada");

    expect(getSql).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  // El cron encola sin sesión: si la tarea nace sin subcuenta, el runner la
  // mata al persistir y la captura del día se pierde entera.
  it("guarda en la subcuenta por defecto cuando nadie especifica una", async () => {
    const sql = vi.fn().mockResolvedValue([{ id: "task-1" }]);
    getSql.mockReturnValue(sql);

    await enqueueScrapeTask({ provider: "overpass", industry: "roofing", city: "Dallas", state: "TX" });

    const values = sql.mock.calls[0].slice(1);
    expect(values).toContain(CLUSTER);
    expect(JSON.parse(values.find((v: unknown) => typeof v === "string" && v.startsWith("{")) as string))
      .toMatchObject({ workspaceId: CLUSTER });
  });

  it("respeta la subcuenta explícita del panel", async () => {
    const sql = vi.fn().mockResolvedValue([{ id: "task-1" }]);
    getSql.mockReturnValue(sql);

    await enqueueScrapeTask({ provider: "overpass", industry: "roofing", workspaceId: "otra" });

    expect(getDefaultWorkspaceId).not.toHaveBeenCalled();
    expect(sql.mock.calls[0].slice(1)).toContain("otra");
  });
});
