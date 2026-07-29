import { describe, expect, it, vi } from "vitest";
import {
  mailboxVerificationStatus,
  verifyEmailMinimum,
} from "@/lib/contact/email-verification";

describe("minimum email verification", () => {
  it("requires valid syntax and at least one usable MX host", async () => {
    const resolver = vi.fn().mockResolvedValue([
      { exchange: "mx1.example.com", priority: 10 },
      { exchange: "mx2.example.com", priority: 20 },
    ]);
    const result = await verifyEmailMinimum(" Owner@Example.com ", resolver);
    expect(result).toMatchObject({
      email: "owner@example.com",
      formatValid: true,
      mxValid: true,
      status: "mx_valid",
    });
    expect(resolver).toHaveBeenCalledWith("example.com");
  });

  it("rejects malformed addresses and null MX responses", async () => {
    const resolver = vi.fn();
    expect((await verifyEmailMinimum("not-an-email", resolver)).reason).toBe("invalid_format");
    expect(resolver).not.toHaveBeenCalled();

    resolver.mockResolvedValue([{ exchange: ".", priority: 0 }]);
    expect((await verifyEmailMinimum("info@example.com", resolver)).reason).toBe("no_mx");
  });

  it("promotes only provider-valid mailboxes beyond MX-only", async () => {
    const minimum = await verifyEmailMinimum(
      "owner@example.com",
      async () => [{ exchange: "mx.example.com", priority: 10 }],
    );
    expect(mailboxVerificationStatus(null, minimum)).toBe("mx_valid");
    expect(mailboxVerificationStatus("valid", minimum)).toBe("verified");
    expect(mailboxVerificationStatus("accept_all", minimum)).toBe("risky");
    expect(mailboxVerificationStatus("invalid", minimum)).toBe("invalid");
  });
});
