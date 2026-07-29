import { describe, expect, it } from "vitest";
import {
  classifyChannel,
  isWithinCallingWindow,
  resolveLeadTimeZone,
  toE164,
} from "@/lib/outreach/channel";

describe("outreach channel classification", () => {
  it("prefers a verified decision-maker email when both channels exist", () => {
    expect(classifyChannel({
      ownerEmail: "owner@example.com",
      ownerPosition: "Founder",
      emailVerificationStatus: "verified",
      phone: "(212) 555-0100",
      country: "US",
    })).toMatchObject({
      segment: "both",
      preferredChannel: "email",
      emailReady: true,
      phoneE164: "+12125550100",
    });
  });

  it("keeps MX-only email out of the email-ready lane", () => {
    expect(classifyChannel({
      email: "info@example.com",
      emailVerificationStatus: "mx_valid",
      phone: "+442079460123",
      country: "GB",
    })).toMatchObject({
      segment: "call",
      preferredChannel: "call",
      emailReady: false,
    });
  });

  it("uses only high-confidence timezones and the 08:00-21:00 local window", () => {
    expect(resolveLeadTimeZone("GB", null)).toBe("Europe/London");
    expect(resolveLeadTimeZone("US", "NY")).toBe("America/New_York");
    expect(resolveLeadTimeZone("US", "FL")).toBeNull();
    expect(resolveLeadTimeZone("US", "FL", null, null, "Orlando")).toBe("America/New_York");
    expect(resolveLeadTimeZone("US", "FL", null, null, "Pensacola")).toBe("America/Chicago");
    expect(resolveLeadTimeZone("US", "TX", null, null, "El Paso")).toBe("America/Denver");
    expect(resolveLeadTimeZone("US", "TX", null, null, "Houston")).toBe("America/Chicago");
    expect(resolveLeadTimeZone("US", "TN", null, null, "Unknown")).toBeNull();
    expect(isWithinCallingWindow("America/New_York", new Date("2026-01-15T13:00:00Z"))).toBe(true);
    expect(isWithinCallingWindow("America/New_York", new Date("2026-01-15T12:59:00Z"))).toBe(false);
  });

  it("normalizes real dialer input to E.164", () => {
    expect(toE164("020 7946 0123", "GB")).toBe("+442079460123");
    expect(toE164("not a phone", "US")).toBeNull();
  });
});
