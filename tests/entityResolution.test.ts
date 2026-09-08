import { describe, expect, it } from "vitest";
import {
  buildEntityIdentity,
  identitiesMatch,
  entityNameSimilarity,
  mergeNormalizedLeads,
} from "@/lib/entity-resolution";
import type { NormalizedLead } from "@/lib/providers/types";

function lead(overrides: Partial<NormalizedLead> = {}): NormalizedLead {
  return {
    source: "openstreetmap",
    source_id: "node/1",
    business_name: "Acme Roofing LLC",
    category: "Roofing",
    industry: "roofing",
    address: "1 Main Street",
    city: "Dallas",
    state: "TX",
    zip: "75201",
    country: "US",
    phone: "",
    website: "",
    email: "",
    latitude: "",
    longitude: "",
    raw_tags: {},
    captured_at: new Date(0).toISOString(),
    ...overrides,
  };
}

describe("entity resolution", () => {
  it("matches the same business when one source adds a phone", () => {
    const withoutPhone = buildEntityIdentity(lead());
    const withPhone = buildEntityIdentity(lead({
      source: "chamber_directory",
      source_id: "member/9",
      phone: "(214) 555-0100",
    }));
    expect(withoutPhone.entityKey).not.toBe(withPhone.entityKey);
    expect(identitiesMatch(withoutPhone, withPhone)).toBe(true);
  });

  it("keeps same-name businesses in different cities separate", () => {
    const dallas = buildEntityIdentity(lead());
    const austin = buildEntityIdentity(lead({
      source_id: "node/2",
      address: "1 Main Street",
      city: "Austin",
      zip: "78701",
    }));
    expect(identitiesMatch(dallas, austin)).toBe(false);
  });

  it("supports conservative fuzzy matching within the same locality", () => {
    const full = buildEntityIdentity(lead());
    const abbreviated = buildEntityIdentity(lead({
      source: "chamber_directory",
      source_id: "member/9",
      business_name: "Acme Roofing Company",
    }));
    expect(entityNameSimilarity(full.normalizedName, abbreviated.normalizedName)).toBeGreaterThan(0.88);
    expect(identitiesMatch(full, abbreviated)).toBe(true);
  });

  it("merges contact fields and retains both source identifiers", () => {
    const merged = mergeNormalizedLeads(
      lead({ website: "https://acme.example" }),
      lead({ source: "chamber_directory", source_id: "member/9", phone: "(214) 555-0100" }),
    );
    expect(merged.phone).toBe("(214) 555-0100");
    expect(merged.website).toBe("https://acme.example");
    expect(merged.raw_tags.entitySources).toEqual({
      chamber_directory: "member/9",
      openstreetmap: "node/1",
    });
  });
});
