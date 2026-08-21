import type { LeadLanguage } from "@/lib/leads/language";

/**
 * Segmentos de producto → campaña Smartlead (dolor + idioma).
 * Los nombres de campaña son el contrato con Smartlead; no renombrar a la ligera.
 */
export const SMARTLEAD_SEGMENT_IDS = [
  "us-sin-sitio-web-en",
  "us-sin-sitio-web-es",
  "us-web-lenta-en",
  "us-web-lenta-es",
  "us-sin-redes-en",
  "us-sin-redes-es",
  "us-pocas-resenas-en",
  "us-pocas-resenas-es",
] as const;

export type SmartleadSegmentId = (typeof SMARTLEAD_SEGMENT_IDS)[number];

export interface SmartleadSegment {
  id: SmartleadSegmentId;
  /** Etiqueta corta para el selector de UI. */
  label: string;
  language: LeadLanguage;
  expectedCampaignName: string;
  /** Patrones ILIKE contra elementos de `pain_signals`. */
  painPatterns: string[];
}

const SEGMENTS: SmartleadSegment[] = [
  {
    id: "us-sin-sitio-web-en",
    label: "Sin sitio web · EN",
    language: "en",
    expectedCampaignName: "US · Sin sitio web · EN · Batch 1",
    painPatterns: ["Sin sitio web%"],
  },
  {
    id: "us-sin-sitio-web-es",
    label: "Sin sitio web · ES",
    language: "es",
    expectedCampaignName: "US · Sin sitio web · ES · Batch 1",
    painPatterns: ["Sin sitio web%"],
  },
  {
    id: "us-web-lenta-en",
    label: "Web lenta · EN",
    language: "en",
    expectedCampaignName: "US · Web lenta · EN · Batch 1",
    painPatterns: ["Web lenta%", "Web muy lenta%"],
  },
  {
    id: "us-web-lenta-es",
    label: "Web lenta · ES",
    language: "es",
    expectedCampaignName: "US · Web lenta · ES · Batch 1",
    painPatterns: ["Web lenta%", "Web muy lenta%"],
  },
  {
    id: "us-sin-redes-en",
    label: "Sin redes · EN",
    language: "en",
    expectedCampaignName: "US · Sin redes · EN · Batch 1",
    painPatterns: ["Sin presencia en redes%"],
  },
  {
    id: "us-sin-redes-es",
    label: "Sin redes · ES",
    language: "es",
    expectedCampaignName: "US · Sin redes · ES · Batch 1",
    painPatterns: ["Sin presencia en redes%"],
  },
  {
    id: "us-pocas-resenas-en",
    label: "Pocas reseñas · EN",
    language: "en",
    expectedCampaignName: "US · Pocas reseñas · EN · Batch 1",
    painPatterns: ["Poca presencia en reseñas%", "Reputación baja%"],
  },
  {
    id: "us-pocas-resenas-es",
    label: "Pocas reseñas · ES",
    language: "es",
    expectedCampaignName: "US · Pocas reseñas · ES · Batch 1",
    painPatterns: ["Poca presencia en reseñas%", "Reputación baja%"],
  },
];

const SEGMENTS_BY_ID = new Map(SEGMENTS.map((segment) => [segment.id, segment]));

export function listSegments(): SmartleadSegment[] {
  return SEGMENTS.slice();
}

export function getSegment(segmentId: string): SmartleadSegment | undefined {
  return SEGMENTS_BY_ID.get(segmentId as SmartleadSegmentId);
}

export function isSmartleadSegmentId(value: string): value is SmartleadSegmentId {
  return SEGMENTS_BY_ID.has(value as SmartleadSegmentId);
}

/** Normaliza nombres de campaña para comparación fuzzy (trim + minúsculas). */
export function normalizeCampaignName(name: string): string {
  return name.trim().toLowerCase();
}

export function matchCampaignNameToSegment(
  campaignName: string | null | undefined,
): SmartleadSegment | undefined {
  if (!campaignName?.trim()) return undefined;
  const normalized = normalizeCampaignName(campaignName);
  return SEGMENTS.find(
    (segment) => normalizeCampaignName(segment.expectedCampaignName) === normalized,
  );
}

export function resolveSegmentId(
  campaignName: string | null | undefined,
): SmartleadSegmentId | undefined {
  return matchCampaignNameToSegment(campaignName)?.id;
}

/** ILIKE de Postgres en JS: `%` = cualquiera, `_` = un carácter; case-insensitive. */
export function matchesPainPattern(value: string, pattern: string): boolean {
  const escaped = pattern
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/%/g, ".*")
    .replace(/_/g, ".");
  return new RegExp(`^${escaped}$`, "i").test(value);
}

/**
 * Primer signal del lead que encaja con los patrones del segmento.
 * Si no hay match, null (el lead no debería haber pasado el filtro SQL).
 */
export function pickPainSignal(
  signals: string[] | null | undefined,
  segment: SmartleadSegment,
): string | null {
  if (!signals?.length) return null;
  for (const signal of signals) {
    if (!signal?.trim()) continue;
    if (segment.painPatterns.some((pattern) => matchesPainPattern(signal, pattern))) {
      return signal;
    }
  }
  return null;
}
