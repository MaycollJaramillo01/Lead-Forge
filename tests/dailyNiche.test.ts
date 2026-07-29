import { describe, expect, it } from "vitest";
import { autoSelectMarkets, getDailyNiche, getDailyNicheIndustries } from "@/lib/markets/dailyNiche";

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

describe("getDailyNicheIndustries (multi-industry)", () => {
  it("returns several distinct industries, starting with today's single niche", () => {
    const at = new Date("2026-07-20T12:00:00.000Z");
    const single = getDailyNiche("US", at);
    const many = getDailyNicheIndustries(at, 4);
    expect(many).toHaveLength(4);
    expect(many[0].slug).toBe(single.industry.slug);
    expect(new Set(many.map((i) => i.slug)).size).toBe(4);
  });

  it("rotates to a different set the next day", () => {
    const a = getDailyNicheIndustries(new Date("2026-07-20T12:00:00.000Z"), 4).map((i) => i.slug);
    const b = getDailyNicheIndustries(new Date("2026-07-21T12:00:00.000Z"), 4).map((i) => i.slug);
    expect(a).not.toEqual(b);
  });
});

describe("autoSelectMarkets (multi-location)", () => {
  it("picks several distinct markets instead of one", () => {
    const markets = autoSelectMarkets("US", new Date("2026-07-20T12:00:00.000Z"), 3);
    expect(markets).toHaveLength(3);
    const names = markets.map((m) => `${m.city}|${m.state}`);
    expect(new Set(names).size).toBe(3);
  });

  it("rotates the window across days to cover every market", () => {
    const a = autoSelectMarkets("GB", new Date("2026-07-20T12:00:00.000Z"), 3).map((m) => m.city);
    const b = autoSelectMarkets("GB", new Date("2026-07-21T12:00:00.000Z"), 3).map((m) => m.city);
    expect(a).not.toEqual(b);
  });
});
