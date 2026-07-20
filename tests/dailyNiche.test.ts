import { describe, expect, it } from "vitest";
import { getDailyNiche } from "@/lib/markets/dailyNiche";

describe("daily niche rotation", () => {
  it("returns the same niche for both countries on the same UTC day", () => {
    const at = new Date("2026-07-20T23:59:00.000Z");
    const us = getDailyNiche("US", at);
    const gb = getDailyNiche("GB", at);
    expect(us.key).toBe("2026-07-20");
    expect(gb.key).toBe("2026-07-20");
    expect(us.industry.slug).toBe(gb.industry.slug);
    expect(us.market).not.toEqual(gb.market);
  });

  it("rotates the niche at the next UTC day", () => {
    const today = getDailyNiche("US", new Date("2026-07-20T12:00:00.000Z"));
    const tomorrow = getDailyNiche("US", new Date("2026-07-21T00:00:00.000Z"));
    expect(tomorrow.key).toBe("2026-07-21");
    expect(tomorrow.industry.slug).not.toBe(today.industry.slug);
    expect(today.nextUpdateAt.toISOString()).toBe("2026-07-21T00:00:00.000Z");
  });
});
