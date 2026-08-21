import { describe, expect, it } from "vitest";

import {
  getSegment,
  listSegments,
  matchCampaignNameToSegment,
  matchesPainPattern,
  normalizeCampaignName,
  pickPainSignal,
  resolveSegmentId,
  SMARTLEAD_SEGMENT_IDS,
} from "@/lib/smartlead-segments";

describe("smartlead-segments", () => {
  it("exposes exactly eight product segments", () => {
    expect(SMARTLEAD_SEGMENT_IDS).toHaveLength(8);
    expect(listSegments()).toHaveLength(8);
  });

  it("resolves campaign names with trim and case-insensitive match", () => {
    const segment = matchCampaignNameToSegment("  us · sin sitio web · en · batch 1  ");
    expect(segment?.id).toBe("us-sin-sitio-web-en");
    expect(resolveSegmentId("US · Web lenta · ES · Batch 1")).toBe("us-web-lenta-es");
    expect(normalizeCampaignName("  Foo  ")).toBe("foo");
    expect(matchCampaignNameToSegment("unknown campaign")).toBeUndefined();
  });

  it("maps each segment to its expected Smartlead campaign name", () => {
    expect(getSegment("us-sin-redes-en")?.expectedCampaignName).toBe(
      "US · Sin redes · EN · Batch 1",
    );
    expect(getSegment("us-pocas-resenas-es")?.expectedCampaignName).toBe(
      "US · Pocas reseñas · ES · Batch 1",
    );
  });

  it("matches pain patterns with ILIKE-style wildcards", () => {
    expect(matchesPainPattern("Web lenta (42/100)", "Web lenta%")).toBe(true);
    expect(matchesPainPattern("Web muy lenta (12/100)", "Web muy lenta%")).toBe(true);
    expect(matchesPainPattern("Sin sitio web", "Sin sitio web%")).toBe(true);
    expect(matchesPainPattern("Sin presencia en redes sociales detectada", "Sin presencia en redes%")).toBe(true);
    expect(matchesPainPattern("Reputación baja en Google (3/5)", "Reputación baja%")).toBe(true);
    expect(matchesPainPattern("Poca presencia en reseñas online", "Poca presencia en reseñas%")).toBe(true);
    expect(matchesPainPattern("Sin certificado de seguridad (SSL)", "Sin sitio web%")).toBe(false);
  });

  it("picks the first pain signal that matches the segment", () => {
    const webLenta = getSegment("us-web-lenta-en")!;
    expect(pickPainSignal(
      ["Sin SSL", "Web lenta (55/100)", "Sin presencia en redes sociales detectada"],
      webLenta,
    )).toBe("Web lenta (55/100)");

    const reseñas = getSegment("us-pocas-resenas-es")!;
    expect(pickPainSignal(
      ["Reputación baja en Google (3.2/5)", "Poca presencia en reseñas online"],
      reseñas,
    )).toBe("Reputación baja en Google (3.2/5)");

    expect(pickPainSignal(["Sin SSL"], webLenta)).toBeNull();
    expect(pickPainSignal([], webLenta)).toBeNull();
    expect(pickPainSignal(null, webLenta)).toBeNull();
  });
});
