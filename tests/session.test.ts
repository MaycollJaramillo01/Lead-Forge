import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth } = vi.hoisted(() => ({ auth: vi.fn() }));

vi.mock("@/auth", () => ({ auth }));

import {
  isAdminSession,
  requireApprovedSession,
} from "@/lib/security/session";

describe("approved sessions", () => {
  beforeEach(() => auth.mockReset());

  it("accepts an approved user", async () => {
    const session = {
      user: {
        id: "00000000-0000-4000-8000-000000000001",
        approved: true,
        role: "user",
      },
    };
    auth.mockResolvedValueOnce(session);

    expect(await requireApprovedSession()).toBe(session);
  });

  it("rejects a revoked user even when its token still says admin", async () => {
    auth.mockResolvedValueOnce({
      user: {
        id: "00000000-0000-4000-8000-000000000001",
        approved: false,
        role: "admin",
      },
    });

    expect(await requireApprovedSession()).toBeNull();
  });

  it("does not grant admin access to a regular approved user", () => {
    expect(isAdminSession({
      user: {
        id: "00000000-0000-4000-8000-000000000001",
        approved: true,
        role: "user",
      },
      expires: "2099-01-01T00:00:00.000Z",
    })).toBe(false);
  });
});
