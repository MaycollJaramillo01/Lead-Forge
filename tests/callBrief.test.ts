import { describe, expect, it } from "vitest";
import {
  buildCallBriefPrompt,
  buildNeedSignals,
  parseCallBrief,
} from "@/lib/outreach/call-brief";

describe("buildNeedSignals", () => {
  it("leads with the no-website gap when there is no site", () => {
    const signals = buildNeedSignals({ name: "Techos MX", hasWebsite: false });
    expect(signals[0]).toContain("No tiene sitio web");
  });

  it("describes only the observed website gaps", () => {
    const signals = buildNeedSignals({
      name: "Plomería Sur",
      hasWebsite: true,
      pageSpeedScore: 40,
      hasSsl: false,
      isMobileFriendly: true,
    });
    expect(signals.some((s) => s.includes("PageSpeed 40/100"))).toBe(true);
    expect(signals.some((s) => s.includes("HTTPS/SSL"))).toBe(true);
    expect(signals.some((s) => s.includes("celular"))).toBe(false);
  });

  it("folds in stored pain signals without duplicating them", () => {
    const signals = buildNeedSignals({
      name: "Café Local",
      hasWebsite: false,
      extraSignals: ["No tiene sitio web", "Sin ficha de Google actualizada"],
    });
    const noWebsiteCount = signals.filter((s) => s.includes("No tiene sitio web")).length;
    expect(noWebsiteCount).toBe(1);
    expect(signals.some((s) => s.includes("ficha de Google"))).toBe(true);
  });
});

describe("buildCallBriefPrompt", () => {
  it("orients the pitch toward Ads when that is the recommended service", () => {
    const [, user] = buildCallBriefPrompt({
      name: "HVAC Pro",
      hasWebsite: true,
      recommendedService: "ads",
    });
    expect(user.content).toContain("Google Ads");
  });
});

describe("parseCallBrief", () => {
  const valid = JSON.stringify({
    summary: "PyME de techado sin presencia digital.",
    opener: "Hola, hablo con...",
    needContext: ["No aparece en Google."],
    valuePitch: "Un sitio de una página que capte llamadas.",
    objections: [{ objection: "Ya tengo Facebook", response: "Suma un sitio propio." }],
    closing: "¿Le comparto una propuesta?",
  });

  it("parses a clean JSON payload", () => {
    const brief = parseCallBrief(valid);
    expect(brief?.opener).toBe("Hola, hablo con...");
    expect(brief?.objections).toHaveLength(1);
  });

  it("tolerates markdown fences and reasoning traces around the JSON", () => {
    const raw = `<think>me preparo</think>\n\n\`\`\`json\n${valid}\n\`\`\``;
    expect(parseCallBrief(raw)?.valuePitch).toContain("una página");
  });

  it("drops objections missing a side and returns null on garbage", () => {
    const partial = JSON.stringify({
      opener: "Hola",
      valuePitch: "Sitio web",
      needContext: [],
      objections: [{ objection: "Sin respuesta" }],
    });
    expect(parseCallBrief(partial)?.objections).toHaveLength(0);
    expect(parseCallBrief("lo siento, no puedo")).toBeNull();
  });
});
