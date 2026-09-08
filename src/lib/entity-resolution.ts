import { createHash } from "node:crypto";
import { normalizeName, normalizePhone, normalizeWebsite, normalizeZip, slug } from "@/lib/normalize";
import type { NormalizedLead } from "@/lib/providers/types";

export interface EntityIdentity {
  entityKey: string;
  sourceKey: string;
  sourceKeys: string[];
  normalizedName: string;
  phone: string;
  domain: string;
  normalizedAddress: string;
  postalCode: string;
  city: string;
  state: string;
  country: string;
}

function fold(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function normalizeDomain(website: string | null | undefined): string {
  const normalized = normalizeWebsite(website);
  if (!normalized) return "";
  try {
    return new URL(normalized).hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
  } catch {
    return "";
  }
}

export function normalizeEntityAddress(
  address: string | null | undefined,
  city: string | null | undefined,
  state: string | null | undefined,
  postalCode: string | null | undefined,
  country: string | null | undefined,
): string {
  if (!address?.trim()) return "";
  return fold([address, city, state, postalCode, country].filter(Boolean).join(" "));
}

function shortHash(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 24);
}

/**
 * Stable identity seed for a new entity. This is only the initial key: stored
 * entities are resolved through every identifier below and keep their existing
 * key when a later source contributes a stronger phone/domain/address.
 */
export function buildEntityIdentity(lead: NormalizedLead): EntityIdentity {
  const normalizedName = normalizeName(lead.business_name)
    .replace(/\b(company|incorporated|limited|plc)\b/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  const phone = normalizePhone(lead.phone, lead.country);
  const domain = normalizeDomain(lead.website);
  const postalCode = normalizeZip(lead.zip, lead.country);
  const city = fold(lead.city);
  const state = fold(lead.state);
  const country = lead.country;
  const normalizedAddress = normalizeEntityAddress(
    lead.address,
    lead.city,
    lead.state,
    postalCode,
    country,
  );
  const sourceKeys = Object.entries(entitySources(lead))
    .filter(([source, id]) => Boolean(source && id))
    .map(([source, id]) => `${fold(source)}:${fold(id)}`)
    .sort();
  const sourceKey = sourceKeys[0] ?? "";

  let entityKey: string;
  if (domain) entityKey = `domain:${domain}`;
  else if (phone) entityKey = `phone:${phone}`;
  else if (normalizedAddress) entityKey = `address:${shortHash(normalizedAddress)}`;
  else if (sourceKey) entityKey = `source:${shortHash(sourceKey)}`;
  else entityKey = `name:${slug(lead.business_name)}:${postalCode || city || "unknown"}`;

  return {
    entityKey,
    sourceKey,
    sourceKeys,
    normalizedName,
    phone,
    domain,
    normalizedAddress,
    postalCode,
    city,
    state,
    country,
  };
}

function bigrams(value: string): Set<string> {
  const compact = fold(value).replace(/\s+/g, " ");
  if (compact.length < 2) return new Set(compact ? [compact] : []);
  const out = new Set<string>();
  for (let index = 0; index < compact.length - 1; index++) out.add(compact.slice(index, index + 2));
  return out;
}

/** Sørensen–Dice similarity, deliberately dependency-free and deterministic. */
export function entityNameSimilarity(left: string, right: string): number {
  if (!left || !right) return 0;
  if (left === right) return 1;
  const a = bigrams(left);
  const b = bigrams(right);
  if (!a.size || !b.size) return 0;
  let overlap = 0;
  for (const item of a) if (b.has(item)) overlap++;
  return (2 * overlap) / (a.size + b.size);
}

/**
 * Conservative entity match: strong exact identifiers win; fuzzy names only
 * participate inside the same postal/city block so homonyms do not collapse.
 */
export function identitiesMatch(left: EntityIdentity, right: EntityIdentity): boolean {
  if (left.country !== right.country) return false;
  if (left.sourceKeys.some((sourceKey) => right.sourceKeys.includes(sourceKey))) return true;
  if (left.phone && left.phone === right.phone) return true;

  const nameSimilarity = entityNameSimilarity(left.normalizedName, right.normalizedName);
  if (left.domain && left.domain === right.domain && nameSimilarity >= 0.55) return true;
  if (
    left.normalizedAddress &&
    left.normalizedAddress === right.normalizedAddress &&
    nameSimilarity >= 0.55
  ) return true;

  const samePostal = Boolean(left.postalCode && left.postalCode === right.postalCode);
  const sameCity = Boolean(
    left.city && left.city === right.city && (!left.state || !right.state || left.state === right.state),
  );
  const conflictingAddresses = Boolean(
    left.normalizedAddress &&
    right.normalizedAddress &&
    left.normalizedAddress !== right.normalizedAddress,
  );
  if (!conflictingAddresses && (samePostal || sameCity) && left.normalizedName === right.normalizedName) return true;
  return samePostal && sameCity && nameSimilarity >= 0.88;
}

function entitySources(lead: NormalizedLead): Record<string, string> {
  const existing = lead.raw_tags.entitySources;
  const sources = existing && typeof existing === "object" && !Array.isArray(existing)
    ? { ...(existing as Record<string, string>) }
    : {};
  if (lead.source && lead.source_id) sources[lead.source] = lead.source_id;
  return sources;
}

function preferText(primary: string, secondary: string): string {
  return primary?.trim() ? primary : secondary;
}

/** Merge complementary source fields without discarding provenance. */
export function mergeNormalizedLeads(primary: NormalizedLead, secondary: NormalizedLead): NormalizedLead {
  const primaryCaptured = Date.parse(primary.captured_at);
  const secondaryCaptured = Date.parse(secondary.captured_at);
  return {
    ...primary,
    business_name: preferText(primary.business_name, secondary.business_name),
    category: preferText(primary.category, secondary.category),
    industry: preferText(primary.industry, secondary.industry),
    address: preferText(primary.address, secondary.address),
    city: preferText(primary.city, secondary.city),
    state: preferText(primary.state, secondary.state),
    zip: preferText(primary.zip, secondary.zip),
    phone: preferText(primary.phone, secondary.phone),
    website: preferText(primary.website, secondary.website),
    email: preferText(primary.email, secondary.email),
    latitude: preferText(primary.latitude, secondary.latitude),
    longitude: preferText(primary.longitude, secondary.longitude),
    raw_tags: {
      ...secondary.raw_tags,
      ...primary.raw_tags,
      entitySources: { ...entitySources(secondary), ...entitySources(primary) },
    },
    captured_at:
      Number.isFinite(primaryCaptured) && Number.isFinite(secondaryCaptured)
        ? new Date(Math.max(primaryCaptured, secondaryCaptured)).toISOString()
        : preferText(primary.captured_at, secondary.captured_at),
  };
}
