import { describe, expect, it } from "vitest";
import {
  dedupeAndRankLeads,
  filterLeadsForPersistence,
  isPersistableDiscoveryLead,
  prepareLead,
  shouldFailDiscovery,
} from "@/lib/tasks/runner";
import type { AuditResult } from "@/lib/audit";
import type { NormalizedLead } from "@/lib/providers/types";

function lead(overrides: Partial<NormalizedLead> = {}): NormalizedLead {
  return {
    source: "openstreetmap",
    source_id: "node/1",
    business_name: "Acme Roofing LLC",
    category: "Roofing",
    industry: "roofing",
    address: "1 Main St",
    city: "Dallas",
    state: "TX",
    zip: "75201",
    country: "US",
    phone: "(214) 555-0100",
    website: "",
    email: "",
    latitude: "32.7",
    longitude: "-96.8",
    raw_tags: {},
    captured_at: new Date(0).toISOString(),
    ...overrides,
  };
}

function audit(overrides: Partial<AuditResult> = {}): AuditResult {
  return {
    hasWebsite: true,
    httpStatus: 200,
    hasHttps: true,
    isMobileFriendly: true,
    perfScore: 0.9,
    seoScore: 0.9,
    accessibilityScore: 0.9,
    lcpMs: 1500,
    cls: 0,
    inpMs: 100,
    inCrux: true,
    techStack: { hasContactForm: true },
    publicPhone: null,
    auditSource: "test",
    ...overrides,
  };
}

describe("task runner lead preparation", () => {
  it("normalizes identity and scores a contactable no-site lead as hot", () => {
    const prepared = prepareLead(lead());
    expect(prepared.normalizedName).toBe("acme roofing");
    expect(prepared.normalizedPhone).toBe("+12145550100");
    expect(prepared.entityKey).toBe("phone:+12145550100");
    expect(prepared.score.priority).toBe("hot");
    expect(prepared.score.recommendedService).toBe("website");
  });

  it("deduplicates a batch and keeps the stronger audited opportunity", () => {
    const raw = lead({ website: "acme.example" });
    const healthy = prepareLead(raw, audit());
    const broken = prepareLead(raw, audit({
      httpStatus: 503,
      perfScore: 0.1,
      isMobileFriendly: false,
      hasHttps: false,
      inCrux: false,
      techStack: { cheapBuilder: true, hasContactForm: false },
    }));
    const ranked = dedupeAndRankLeads([healthy, broken]);
    expect(ranked).toHaveLength(1);
    expect(ranked[0].score.opportunityScore).toBe(broken.score.opportunityScore);
  });

  it("merges complementary fields from the same entity across sources", () => {
    const siteOnly = prepareLead(lead({ source_id: "node/2", phone: "", website: "acme.example" }));
    const phoneOnly = prepareLead(lead({ source: "chamber_directory", source_id: "member/9", website: "" }));
    const [merged] = dedupeAndRankLeads([siteOnly, phoneOnly]);
    expect(merged.normalizedPhone).toBe("+12145550100");
    expect(merged.normalizedWebsite).toBe("https://acme.example");
    expect(merged.raw.raw_tags.entitySources).toEqual(expect.objectContaining({
      openstreetmap: "node/2",
      chamber_directory: "member/9",
    }));
  });

  it("ranks contactable opportunities before uncontactable records", () => {
    const contactable = prepareLead(lead({ source_id: "node/1" }));
    const uncontactable = prepareLead(lead({
      source_id: "node/2",
      business_name: "No Contact Roofing",
      phone: "",
      address: "",
      city: "",
      zip: "",
    }));
    const ranked = dedupeAndRankLeads([uncontactable, contactable]);
    expect(ranked[0].raw.business_name).toBe("Acme Roofing LLC");
  });

  it("keeps only named leads with valid phones for a phone-required search", () => {
    const contactable = prepareLead(lead());
    const noPhone = prepareLead(lead({ source_id: "node/2", phone: "" }));
    expect(filterLeadsForPersistence([noPhone, contactable], true)).toEqual([contactable]);
    expect(filterLeadsForPersistence([noPhone, contactable], false)).toHaveLength(2);
  });

  it("persists only explicit public Latino-audience signals when requested", () => {
    const generic = prepareLead(lead());
    const signaled = prepareLead(
      lead({ source_id: "node/2", business_name: "Mercado Latino" }),
      null,
      "señal pública: latino",
    );
    expect(filterLeadsForPersistence([generic, signaled], false, true)).toEqual([signaled]);
  });
});

describe("shouldFailDiscovery", () => {
  // Un 429 de Overpass cerraba la tarea en 'completed' con 0 leads, idéntica a
  // una plaza sin negocios: nadie la reintentaba.
  it("marca error cuando no hubo leads y alguna fuente se cayó", () => {
    expect(shouldFailDiscovery(0, 1)).toBe(true);
  });

  it("no marca error en un mercado realmente vacío", () => {
    expect(shouldFailDiscovery(0, 0)).toBe(false);
  });

  // Un fallo parcial con resultados sigue siendo una captura válida.
  it("no marca error si algo se trajo, aunque una fuente fallara", () => {
    expect(shouldFailDiscovery(12, 1)).toBe(false);
  });
});

describe("persistent-source policy", () => {
  it("keeps Google Places results transient", () => {
    expect(isPersistableDiscoveryLead(lead({ source: "google_places" }))).toBe(false);
    expect(isPersistableDiscoveryLead(lead({ source: "openstreetmap" }))).toBe(true);
  });
});
