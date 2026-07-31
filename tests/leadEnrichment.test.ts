import { describe, expect, it } from "vitest";
import { calculatePainScore, pageSpeedIssues } from "@/lib/lead-enrichment";
import { selectHunterContact } from "@/lib/providers/hunter";
import { isPrivateIp } from "@/lib/security/public-url";

describe("calculatePainScore", () => {
  it("marks a business without a website as a critical web-development opportunity", () => {
    const result = calculatePainScore({
      name: "Example",
      owner_email: undefined,
      social_profiles: {},
      tech_stack: [],
    });
    expect(result.score).toBe(70);
    expect(result.priority).toBe("critical");
    expect(result.recommended_service).toBe("Desarrollo web completo");
    expect(result.signals).toContain("Sin sitio web");
  });

  it("caps stacked pain signals at 100", () => {
    const result = calculatePainScore({
      website: "http://example.com",
      page_speed_score: 20,
      has_ssl: false,
      has_cms: false,
      owner_email: undefined,
      tech_stack: ["Adobe Flash"],
      social_profiles: {},
      rating: 2.5,
      reviews_count: 8,
    });
    expect(result.score).toBe(100);
    expect(result.priority).toBe("critical");
  });
});

describe("pageSpeedIssues", () => {
  it("turns failing web vitals into readable issues", () => {
    const issues = pageSpeedIssues({
      hasWebsite: true,
      httpStatus: 200,
      hasHttps: true,
      isMobileFriendly: false,
      perfScore: 0.3,
      seoScore: null,
      accessibilityScore: null,
      lcpMs: 4200,
      cls: 0.2,
      fidMs: 180,
      tbtMs: 640,
      inpMs: null,
      inCrux: false,
      techStack: null,
      socialProfiles: {},
      publicPhone: null,
      auditSource: "test",
    });
    expect(issues).toEqual(expect.arrayContaining(["LCP alto (4.2 s)", "CLS alto (0.200)", "FID alto (180 ms)", "TBT alto (640 ms)", "La página no está optimizada para móvil"]));
  });
});

describe("selectHunterContact", () => {
  it("prefers a decision maker over a higher-confidence generic contact", () => {
    const selected = selectHunterContact([
      { value: "sales@example.com", position: "Sales", confidence: 99, verification: { status: "valid" } },
      { value: "owner@example.com", position: "Founder & CEO", confidence: 80, first_name: "Ada" },
    ]);
    expect(selected?.value).toBe("owner@example.com");
  });
});

describe("isPrivateIp", () => {
  it("blocks local and metadata network ranges", () => {
    expect(isPrivateIp("127.0.0.1")).toBe(true);
    expect(isPrivateIp("169.254.169.254")).toBe(true);
    expect(isPrivateIp("10.1.2.3")).toBe(true);
    expect(isPrivateIp("192.0.2.1")).toBe(true);
    expect(isPrivateIp("198.51.100.1")).toBe(true);
    expect(isPrivateIp("203.0.113.1")).toBe(true);
    expect(isPrivateIp("::1")).toBe(true);
    expect(isPrivateIp("fc00::1")).toBe(true);
    expect(isPrivateIp("fe80::1")).toBe(true);
    expect(isPrivateIp("2002:0a00:0001::")).toBe(true);
    expect(isPrivateIp("8.8.8.8")).toBe(false);
    expect(isPrivateIp("2606:4700:4700::1111")).toBe(false);
    expect(isPrivateIp("2001:4860:4860::8888")).toBe(false);
  });
});
