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

  // Un ENOTFOUND/ENODATA sí prueba que el dominio no recibe correo. Un
  // EAI_AGAIN o un timeout NO prueba nada: antes ambos caían en "invalid" y un
  // hipo de DNS sacaba al lead de toda campaña, sin camino de reintento.
  it("separates a domain with no mail from a resolver that just failed", async () => {
    const permanent = await verifyEmailMinimum(
      "owner@example.com",
      async () => { throw Object.assign(new Error("no such host"), { code: "ENOTFOUND" }); },
    );
    expect(permanent).toMatchObject({ status: "invalid", reason: "no_mx" });

    const transient = await verifyEmailMinimum(
      "owner@example.com",
      async () => { throw Object.assign(new Error("try again"), { code: "EAI_AGAIN" }); },
    );
    expect(transient).toMatchObject({ status: "unknown", reason: "mx_lookup_failed:EAI_AGAIN" });

    const unlabelled = await verifyEmailMinimum(
      "owner@example.com",
      async () => { throw new Error("socket hang up"); },
    );
    expect(unlabelled.status).toBe("unknown");
  });

  it("never marks a lead invalid because our own resolver failed", async () => {
    const unknown = await verifyEmailMinimum(
      "owner@example.com",
      async () => { throw Object.assign(new Error("timeout"), { code: "ETIMEOUT" }); },
    );
    expect(mailboxVerificationStatus(null, unknown)).toBe("unverified");
    // Ni siquiera un "valid" del proveedor promueve algo que no pudimos resolver.
    expect(mailboxVerificationStatus("valid", unknown)).toBe("unverified");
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
