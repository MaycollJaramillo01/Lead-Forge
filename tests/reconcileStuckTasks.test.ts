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
