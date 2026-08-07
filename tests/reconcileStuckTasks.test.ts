import { describe, expect, it, vi } from "vitest";
import {
  reconcileOrphanedTasks,
  type ReconcileDependencies,
} from "@/lib/inngest/functions/reconcileStuckTasks";

describe("reconcileOrphanedTasks", () => {
  it("really requeues an expired running task and abandons maxed-out work", async () => {
    const requeue = vi.fn();
    const abandon = vi.fn();
    const dependencies: ReconcileDependencies = {
      findOrphans: vi.fn().mockResolvedValue([
        { id: "stale-running", attemptCount: 2 },
        { id: "maxed", attemptCount: 5 },
      ]),
      requeue,
      abandon,
    };

    const result = await reconcileOrphanedTasks(dependencies);
    expect(requeue).toHaveBeenCalledWith({ id: "stale-running", attemptCount: 2 });
    expect(abandon).toHaveBeenCalledWith({ id: "maxed", attemptCount: 5 });
    expect(result).toEqual({ checked: 2, requeued: 1, abandoned: 1 });
  });
});

describe("requeueOrphanedTask", () => {
  // attempt_count subía SOLO dentro de executeScrapeTask. Si el evento se
  // entregaba pero la función nunca corría (app sin sincronizar con Inngest),
  // el contador no avanzaba y la tarea se reencolaba cada 15 minutos para
  // siempre, sin alcanzar nunca MAX_ATTEMPTS ni caer en revisión.
  it("counts the attempt so a never-executed task eventually gets abandoned", async () => {
    const queries: string[] = [];
    const sql = vi.fn(async (parts: TemplateStringsArray) => {
      queries.push(parts.join("?"));
      return [];
    });
    vi.doMock("@/lib/db", () => ({ getSql: () => sql }));
    vi.resetModules();
    const { requeueOrphanedTask } = await import(
      "@/lib/inngest/functions/reconcileStuckTasks"
    );

    await requeueOrphanedTask({ id: "task-1", attemptCount: 2 }, vi.fn());

    expect(queries.join("\n")).toContain("attempt_count = attempt_count + 1");
    vi.doUnmock("@/lib/db");
    vi.resetModules();
  });
});
