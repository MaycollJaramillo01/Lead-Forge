import { describe, expect, it } from "vitest";
import { industryMatchesText } from "@/lib/industry/map";

describe("industryMatchesText", () => {
  it("matches on the industry's own display name", () => {
    expect(industryMatchesText("roofing", "Roofing Contractor")).toBe(true);
  });

  it("matches on a configured nameHint even when the display name differs", () => {
    expect(industryMatchesText("cleaning", "Acme Janitorial Services")).toBe(true);
  });

  it("is case-insensitive and checks every supplied text", () => {
    expect(industryMatchesText("dental", "", "FAMILY DENTAL CARE")).toBe(true);
  });

  it("returns false when nothing matches", () => {
    expect(industryMatchesText("roofing", "Downtown Dental Care")).toBe(false);
  });

  it("returns false for an unknown industry slug", () => {
    expect(industryMatchesText("aliens", "Alien Roofing")).toBe(false);
  });

  it("returns false when no text is supplied", () => {
    expect(industryMatchesText("roofing")).toBe(false);
    expect(industryMatchesText("roofing", "", null, undefined)).toBe(false);
  });
});
