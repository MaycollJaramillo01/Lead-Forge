import { describe, expect, it } from "vitest";
import { extractPublicEmails } from "@/lib/contact/email";
import { inspectWhatsAppNumber } from "@/lib/contact/whatsapp";

describe("public email extraction", () => {
  it("extracts and normalizes mailto and visible business emails", () => {
    const html = `
      <a href="mailto:Info@RoofingCo.com?subject=Estimate">Email us</a>
      <p>También puede escribir a ventas@roofingco.com.</p>
    `;
    expect(extractPublicEmails(html)).toEqual([
      "info@roofingco.com",
      "ventas@roofingco.com",
    ]);
  });

  it("rejects placeholders, no-reply addresses, and image-like matches", () => {
    const html = `
      example@example.com no-reply@roofingco.com logo@2x.png
      contacto@roofingco.com
    `;
    expect(extractPublicEmails(html)).toEqual(["contacto@roofingco.com"]);
  });
});

describe("WhatsApp contact inspection", () => {
  it("normalizes a US phone and builds wa.me without claiming registration", () => {
    expect(inspectWhatsAppNumber("(713) 555-0123")).toMatchObject({
      formatValid: true,
      e164: "+17135550123",
      waMeUrl: "https://wa.me/17135550123",
      registrationStatus: "unknown",
    });
  });

  it("rejects an invalid phone format", () => {
    expect(inspectWhatsAppNumber("123")).toMatchObject({
      formatValid: false,
      e164: null,
      waMeUrl: null,
      registrationStatus: "unknown",
    });
  });
});
