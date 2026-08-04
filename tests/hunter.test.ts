import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { reserveMonthlyBudget, finalizeUsageReservation, logUsage, workspaceHunterCap } =
  vi.hoisted(() => ({
    reserveMonthlyBudget: vi.fn(),
    finalizeUsageReservation: vi.fn(),
    logUsage: vi.fn(),
    workspaceHunterCap: vi.fn(),
  }));

vi.mock("@/lib/usage/log", () => ({
  reserveMonthlyBudget,
  finalizeUsageReservation,
  logUsage,
}));
vi.mock("@/lib/budget/hunter", () => ({ workspaceHunterCap }));

import { findEmail, HunterRetryableError } from "@/lib/providers/hunter";

describe("Hunter budget and transient failures", () => {
  beforeEach(() => {
    vi.stubEnv("HUNTER_API_KEY", "test-key");
    reserveMonthlyBudget.mockReset();
    finalizeUsageReservation.mockReset();
    logUsage.mockReset();
    workspaceHunterCap.mockReset().mockResolvedValue(600);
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

    const result = await findEmail("example.com", null);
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

    await expect(findEmail("example.com", null)).rejects.toBeInstanceOf(HunterRetryableError);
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

    await expect(findEmail("example.com", null)).rejects.toBeInstanceOf(HunterRetryableError);
    expect(finalizeUsageReservation).toHaveBeenCalledWith("101", {
      httpStatus: 0,
      release: true,
    });
  });

  // El crédito se mide contra la tajada de la subcuenta, no contra el pozo de
  // la agencia: sin esto un lote podía vaciar la cuota mensual de todos.
  it("charges the slot against the workspace cap when a workspace is given", async () => {
    reserveMonthlyBudget.mockResolvedValue({
      allowed: true,
      cap: 600,
      used: 12,
      reservationId: "202",
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      status: 200,
      json: vi.fn().mockResolvedValue({ data: { emails: [] } }),
    }));

    await findEmail("example.com", "ws-cluster");

    expect(workspaceHunterCap).toHaveBeenCalledWith("ws-cluster");
    expect(reserveMonthlyBudget).toHaveBeenCalledWith(
      "hunter",
      "domain-search",
      "BUDGET_HUNTER_MONTHLY",
      { workspaceId: "ws-cluster", cap: 600 },
    );
  });

  it("keeps the global quota when no workspace is given", async () => {
    reserveMonthlyBudget.mockResolvedValue({
      allowed: true,
      cap: 2000,
      used: 12,
      reservationId: "203",
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      status: 200,
      json: vi.fn().mockResolvedValue({ data: { emails: [] } }),
    }));

    await findEmail("example.com", null);

    expect(workspaceHunterCap).not.toHaveBeenCalled();
    expect(reserveMonthlyBudget).toHaveBeenCalledWith(
      "hunter",
      "domain-search",
      "BUDGET_HUNTER_MONTHLY",
      undefined,
    );
  });
});