import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { reserveMonthlyBudget, finalizeUsageReservation, logUsage } =
  vi.hoisted(() => ({
    reserveMonthlyBudget: vi.fn(),
    finalizeUsageReservation: vi.fn(),
    logUsage: vi.fn(),
  }));

vi.mock("@/lib/usage/log", () => ({
  reserveMonthlyBudget,
  finalizeUsageReservation,
  logUsage,
}));

import { findEmail, HunterRetryableError } from "@/lib/providers/hunter";

describe("Hunter budget and transient failures", () => {
  beforeEach(() => {
    vi.stubEnv("HUNTER_API_KEY", "test-key");
    reserveMonthlyBudget.mockReset();
    finalizeUsageReservation.mockReset();
    logUsage.mockReset();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("does not call Hunter after the atomic budget guard denies a slot", async () => {
    reserveMonthlyBudget.mockResolvedValue({
      allowed: false,
      cap: 50,
      used: 50,
      reservationId: null,
    });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await findEmail("example.com");
    expect(result.outcome).toBe("budget_exhausted");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("releases the reservation and surfaces retryable status 429", async () => {
    reserveMonthlyBudget.mockResolvedValue({
      allowed: true,
      cap: 50,
      used: 4,
      reservationId: "101",
    });
    const fetchMock = vi.fn().mockResolvedValue({
      status: 429,
      json: vi.fn().mockResolvedValue({ errors: [{ code: "RATE_LIMITED" }] }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(findEmail("example.com")).rejects.toBeInstanceOf(HunterRetryableError);
    expect(finalizeUsageReservation).toHaveBeenCalledWith("101", {
      httpStatus: 429,
      creditsUsed: 0,
      release: true,
    });
  });

  it("releases the reservation and surfaces retryable timeout error", async () => {
    reserveMonthlyBudget.mockResolvedValue({
      allowed: true,
      cap: 50,
      used: 4,
      reservationId: "101",
    });
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(findEmail("example.com")).rejects.toBeInstanceOf(HunterRetryableError);
    expect(finalizeUsageReservation).toHaveBeenCalledWith("101", {
      httpStatus: 0,
      release: true,
    });
  });
});