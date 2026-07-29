import { beforeEach, describe, expect, it, vi } from "vitest";

const { get, isAxiosError, reserveMonthlyBudget, finalizeUsageReservation, logUsage } =
  vi.hoisted(() => ({
    get: vi.fn(),
    isAxiosError: vi.fn(() => true),
    reserveMonthlyBudget: vi.fn(),
    finalizeUsageReservation: vi.fn(),
    logUsage: vi.fn(),
  }));

vi.mock("axios", () => ({
  default: { get, isAxiosError },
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
    get.mockReset();
    reserveMonthlyBudget.mockReset();
    finalizeUsageReservation.mockReset();
    logUsage.mockReset();
    isAxiosError.mockReturnValue(true);
  });

  it("does not call Hunter after the atomic budget guard denies a slot", async () => {
    reserveMonthlyBudget.mockResolvedValue({
      allowed: false,
      cap: 50,
      used: 50,
      reservationId: null,
    });
    const result = await findEmail("example.com");
    expect(result.outcome).toBe("budget_exhausted");
    expect(get).not.toHaveBeenCalled();
  });

  it.each([
    [429, undefined],
    [0, "ECONNABORTED"],
  ])("releases the reservation and surfaces retryable status %s", async (status, code) => {
    reserveMonthlyBudget.mockResolvedValue({
      allowed: true,
      cap: 50,
      used: 4,
      reservationId: "101",
    });
    get.mockRejectedValue({ response: status ? { status } : undefined, code });

    await expect(findEmail("example.com")).rejects.toBeInstanceOf(HunterRetryableError);
    expect(finalizeUsageReservation).toHaveBeenCalledWith("101", {
      httpStatus: status,
      release: true,
    });
  });
});
