import { describe, expect, it } from "vitest";
import { selectBusinessEmail } from "@/../scripts/run-public-email-lot";

describe("selectBusinessEmail", () => {
  it("prefers an address belonging to the official website", () => {
    expect(selectBusinessEmail([
      { email: "agency@builder.example", sourceUrl: "https://company.example" },
      { email: "ventas@company.example", sourceUrl: "https://company.example/contacto" },
    ], "https://www.company.example")).toMatchObject({ email: "ventas@company.example" });
  });

  it("accepts a public free-mail address from the official site", () => {
    expect(selectBusinessEmail([
      { email: "negocio@gmail.com", sourceUrl: "https://company.example/contact" },
    ], "https://company.example")).toMatchObject({ email: "negocio@gmail.com" });
  });

  it("rejects unrelated embedded vendor addresses", () => {
    expect(selectBusinessEmail([
      { email: "support@website-vendor.example", sourceUrl: "https://company.example" },
    ], "https://company.example")).toBeNull();
  });
});
