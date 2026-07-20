import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSql, send } = vi.hoisted(() => ({
  getSql: vi.fn(),
  send: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ getSql }));
vi.mock("@/lib/inngest/client", () => ({ inngest: { send } }));

import { enqueueScrapeTask } from "@/lib/tasks/service";

describe("scrape task service configuration", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    getSql.mockReset();
    send.mockReset();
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
});
