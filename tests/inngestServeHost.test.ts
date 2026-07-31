import { afterEach, describe, expect, it, vi } from "vitest";
import { getInngestServeHost } from "@/lib/inngest/serve-host";

describe("getInngestServeHost", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("uses Vercel's stable project domain in production", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "lead-forge-tau.vercel.app");

    expect(getInngestServeHost()).toBe("https://lead-forge-tau.vercel.app");
  });

  it("does not redirect preview registrations to production", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "lead-forge-tau.vercel.app");

    expect(getInngestServeHost()).toBeUndefined();
  });

  it("falls back to request inference when the production domain is unavailable", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "  ");

    expect(getInngestServeHost()).toBeUndefined();
  });
});
