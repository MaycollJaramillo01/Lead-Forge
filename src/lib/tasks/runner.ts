import { getSql } from "@/lib/db";
import {
  buildEntityIdentity,
  identitiesMatch,
  mergeNormalizedLeads,
  type EntityIdentity,
} from "@/lib/entity-resolution";
import { runAudit, type AuditResult } from "@/lib/audit";
import { isSmallBusinessLead } from "@/lib/markets/chains";
import { findLatinoAudienceSignal } from "@/lib/markets/latinoConstruction";
import { normalizeWebsite, normalizeZip } from "@/lib/normalize";
import { businessFeedProvider } from "@/lib/providers/businessFeed";
import { chamberDirectoryProvider } from "@/lib/providers/chamberDirectory";
import { geoapifyProvider, geocodeCity, geocodeZip } from "@/lib/providers/geoapify";
import { licenseRegistryProvider } from "@/lib/providers/licenseRegistry";
import { overpassProvider } from "@/lib/providers/overpass";
import {
  buildDiscoveryPlan,
  type PersistentDiscoverySource,
} from "@/lib/providers/routing";
import { structuredDataProvider } from "@/lib/providers/structuredData";
import type { DiscoveryParams, NormalizedLead } from "@/lib/providers/types";
import { computeOpportunityScore, type OpportunityScoreResult } from "@/lib/scoring";
import { resolveLeadTimeZone } from "@/lib/outreach/channel";
import type { ScrapeTaskPayload } from "./service";

export interface PreparedLead {
  raw: NormalizedLead;
  normalizedName: string;
  normalizedPhone: string;
  normalizedWebsite: string;
  normalizedZip: string;
  entityKey: string;
  identity: EntityIdentity;
  audit: AuditResult | null;
  score: OpportunityScoreResult;
  latinoSignal: string | null;
  phoneSource: string | null;
}

export interface TaskResult {
  taskId: string;
  leadsCount: number;
  status: "completed";
}

function auditSignals(audit: AuditResult | null) {
  const tech = (audit?.techStack ?? {}) as Record<string, unknown>;
  return {
    websiteReachable: audit?.httpStatus != null ? audit.httpStatus < 400 : null,
    cheapBuilder: (tech.cheapBuilder as boolean | undefined) ?? null,
    hasContactForm: (tech.hasContactForm as boolean | undefined) ?? null,
  };
}

/** Pure normalization + transparent propensity scoring, exported for tests. */
export function prepareLead(
  raw: NormalizedLead,
  audit: AuditResult | null = null,
  latinoSignal: string | null = null,
  phoneSource: string | null = null,
): PreparedLead {
  const identity = buildEntityIdentity(raw);
  const normalizedName = identity.normalizedName;
  const normalizedPhone = identity.phone;
  const normalizedWebsite = normalizeWebsite(raw.website);
  const normalizedZip = normalizeZip(raw.zip, raw.country);
  const signals = auditSignals(audit);
  const score = computeOpportunityScore({
    industry: raw.industry,
    isActive: true,
    hasPhone: Boolean(normalizedPhone),
    hasEmail: Boolean(raw.email?.trim()),
    hasAddress: Boolean(raw.address?.trim() || raw.city?.trim()),
    hasWebsite: Boolean(normalizedWebsite),
    websiteReachable: signals.websiteReachable,
    perfScore: audit?.perfScore ?? null,
    isMobileFriendly: audit?.isMobileFriendly ?? null,
    hasHttps: audit?.hasHttps ?? null,
    cheapBuilder: signals.cheapBuilder,
    hasContactForm: signals.hasContactForm,
    inCrux: audit?.inCrux ?? null,
  });

  return {
    raw,
    normalizedName,
    normalizedPhone,
    normalizedWebsite,
    normalizedZip,
    entityKey: identity.entityKey,
    identity,
    audit,
    score,
    latinoSignal,
    phoneSource: normalizedPhone ? (phoneSource ?? raw.source) : null,
  };
}

/** Enforces the permanent-search contract after source and website enrichment. */
export function filterLeadsForPersistence(
  leads: PreparedLead[],
  requirePhone: boolean,
  requireLatinoAudienceSignal = false,
): PreparedLead[] {
  return leads.filter((lead) =>
    (!requirePhone || Boolean(lead.normalizedName && lead.normalizedPhone)) &&
    (!requireLatinoAudienceSignal || Boolean(lead.latinoSignal))
  );
}

/** How long a business stays "already captured" and is skipped on re-scrape. */
const DEDUP_WINDOW_DAYS = Math.max(0, Number(process.env.SCRAPE_DEDUP_DAYS ?? "30"));

/**
 * Drops leads whose dedupe_key was already captured within the dedup window so
 * a monthly (or more frequent) re-scrape never re-imports the same businesses.
 * Set SCRAPE_DEDUP_DAYS=0 to disable.
 *
 * Excepción deliberada: una recaptura que trae un dato de contacto que el
 * registro guardado NO tiene (teléfono, web o email) se conserva en vez de
 * descartarse — persistLead hace upsert con COALESCE, así que ese dato se
 * fusiona sobre el registro existente en lugar de crear un duplicado. Antes,
 * la ventana tiraba la versión con más información por llegar segunda.
 *
 * La ventana es POR SUBCUENTA. Sin el filtro de workspace, un negocio captado
 * por una subcuenta desaparecía de las búsquedas de todas las demás durante la
 * ventana entera, y esa subcuenta jamás llegaba a tenerlo: cada workspace es un
 * inventario de leads independiente.
 */
export async function excludeRecentlySeen(
  leads: PreparedLead[],
  workspaceId: string,
): Promise<PreparedLead[]> {
  const keys = [...new Set(leads.map((lead) => lead.entityKey).filter(Boolean))];
  if (!keys.length) return leads;
  const phones = [...new Set(leads.map((lead) => lead.identity.phone).filter(Boolean))];
  const websites = [...new Set(leads.map((lead) => lead.normalizedWebsite).filter(Boolean))];
  const names = [...new Set(leads.map((lead) => lead.identity.normalizedName).filter(Boolean))];
  const postals = [...new Set(leads.map((lead) => lead.identity.postalCode).filter(Boolean))];
  const cities = [...new Set(leads.map((lead) => lead.identity.city).filter(Boolean))];
  const sql = getSql();
  const rows = (await sql`
    SELECT id, entity_key, dedupe_key, source, name, source_metadata, entity_sources,
      entity_source_keys,
      phone_e164, website, address, city, region, postal_code, country, last_seen_at,
      canonical_domain, normalized_address,
      (phone_e164 IS NULL) AS stored_sin_telefono,
      (NULLIF(website, '') IS NULL) AS stored_sin_web,
      (NULLIF(email, '') IS NULL) AS stored_sin_email
    FROM leads
    WHERE workspace_id = ${workspaceId}
      AND (
        dedupe_key = ANY(${keys}::text[])
        OR phone_e164 = ANY(${phones}::text[])
        OR website = ANY(${websites}::text[])
        OR postal_code = ANY(${postals}::text[])
        OR (
          normalized_name = ANY(${names}::text[])
          AND LOWER(COALESCE(city, '')) = ANY(${cities}::text[])
        )
      )
  `) as Array<Record<string, unknown>>;
  const stored = rows.map((row) => ({ row, identity: identityFromStoredRow(row) }));
  const cutoff = Date.now() - DEDUP_WINDOW_DAYS * 86_400_000;

  return leads.flatMap((lead) => {
    const matched = stored.find((candidate) => identitiesMatch(lead.identity, candidate.identity));
    if (!matched) return [lead];
    const entityKey = String(matched.row.entity_key ?? matched.row.dedupe_key ?? lead.entityKey);
    const contributesData =
      (Boolean(matched.row.stored_sin_telefono) && Boolean(lead.normalizedPhone)) ||
      (Boolean(matched.row.stored_sin_web) && Boolean(lead.normalizedWebsite)) ||
      (Boolean(matched.row.stored_sin_email) && Boolean(lead.raw.email?.trim()));
    const seenAt = new Date(String(matched.row.last_seen_at ?? 0)).getTime();
    if (
      DEDUP_WINDOW_DAYS > 0 &&
      Number.isFinite(seenAt) &&
      seenAt >= cutoff &&
      !contributesData
    ) return [];
    return [{ ...lead, entityKey }];
  });
}

function identityFromStoredRow(row: Record<string, unknown>): EntityIdentity {
  const source = String(row.source ?? "legacy");
  const entitySources = row.entity_sources && typeof row.entity_sources === "object"
    ? row.entity_sources as Record<string, unknown>
    : {};
  const metadata = row.source_metadata && typeof row.source_metadata === "object"
    ? row.source_metadata as Record<string, unknown>
    : {};
  return buildEntityIdentity({
    source,
    source_id: String(entitySources[source] ?? metadata.sourceId ?? row.id ?? ""),
    business_name: String(row.name ?? ""),
    category: "",
    industry: "",
    address: String(row.address ?? ""),
    city: String(row.city ?? ""),
    state: String(row.region ?? ""),
    zip: String(row.postal_code ?? ""),
    country: (row.country ?? "US") as NormalizedLead["country"],
    phone: String(row.phone_e164 ?? ""),
    website: String(row.website ?? ""),
    email: "",
    latitude: "",
    longitude: "",
    raw_tags: { entitySources },
    captured_at: new Date(0).toISOString(),
  });
}

function informationCount(lead: PreparedLead): number {
  return [
    lead.normalizedPhone,
    lead.normalizedWebsite,
    lead.raw.email,
    lead.raw.address,
    lead.raw.city,
    lead.raw.zip,
    lead.raw.latitude,
    lead.raw.longitude,
  ].filter(Boolean).length;
}

function mergePreparedLeads(left: PreparedLead, right: PreparedLead): PreparedLead {
  const leftInformation = informationCount(left);
  const rightInformation = informationCount(right);
  const primary = leftInformation > rightInformation ||
      (leftInformation === rightInformation && left.score.opportunityScore >= right.score.opportunityScore)
    ? left
    : right;
  const secondary = primary === left ? right : left;
  const raw = mergeNormalizedLeads(primary.raw, secondary.raw);
  const audit = primary.audit ?? secondary.audit;
  const merged = prepareLead(
    raw,
    audit,
    primary.latinoSignal ?? secondary.latinoSignal,
    raw.phone === primary.raw.phone ? primary.phoneSource : secondary.phoneSource,
  );
  return { ...merged, entityKey: left.entityKey };
}

/** Pure in-batch entity resolution, field merge and sales-priority ordering. */
export function dedupeAndRankLeads(leads: PreparedLead[]): PreparedLead[] {
  const candidates = leads.filter((lead) => Boolean(lead.normalizedName));
  const parent = candidates.map((_, index) => index);
  const find = (index: number): number => {
    let current = index;
    while (parent[current] !== current) {
      parent[current] = parent[parent[current]];
      current = parent[current];
    }
    return current;
  };
  const union = (left: number, right: number): void => {
    const a = find(left);
    const b = find(right);
    if (a !== b) parent[b] = a;
  };
  const indexesBySignal = new Map<string, number[]>();
  const signalKeys = (identity: EntityIdentity): string[] => {
    const locality = identity.postalCode || `${identity.state}:${identity.city}`;
    return [
      ...identity.sourceKeys.map((key) => `source:${key}`),
      identity.phone ? `phone:${identity.phone}` : "",
      identity.domain ? `domain:${identity.domain}` : "",
      identity.normalizedAddress ? `address:${identity.normalizedAddress}` : "",
      locality ? `name:${locality}:${identity.normalizedName}` : "",
      identity.postalCode && identity.city
        ? `fuzzy:${identity.postalCode}:${identity.city}`
        : "",
    ].filter(Boolean);
  };

  candidates.forEach((lead, index) => {
    const keys = signalKeys(lead.identity);
    const possible = new Set<number>();
    for (const key of keys) for (const previous of indexesBySignal.get(key) ?? []) possible.add(previous);
    for (const previous of possible) {
      if (identitiesMatch(candidates[previous].identity, lead.identity)) union(previous, index);
    }
    for (const key of keys) {
      const indexes = indexesBySignal.get(key) ?? [];
      indexes.push(index);
      indexesBySignal.set(key, indexes);
    }
  });

  const mergedByRoot = new Map<number, PreparedLead>();
  candidates.forEach((lead, index) => {
    const root = find(index);
    const current = mergedByRoot.get(root);
    mergedByRoot.set(root, current ? mergePreparedLeads(current, lead) : lead);
  });
  const entities = [...mergedByRoot.values()];
  for (const lead of entities) {
    // Keep source aliases from every transitive match available to persistence.
    lead.identity = buildEntityIdentity(lead.raw);
  }
  return entities.sort((a, b) =>
    b.score.opportunityScore - a.score.opportunityScore ||
    b.score.contactabilityScore - a.score.contactabilityScore ||
    a.raw.business_name.localeCompare(b.raw.business_name),
  );
}

/** Below this, a directory-first trade search activates its OSM fallback. */
const PERSISTENT_SOURCE_FALLBACK_THRESHOLD = Math.max(
  0,
  Number(process.env.PERSISTENT_SOURCE_FALLBACK_THRESHOLD ?? "15"),
);

/**
 * Cero leads CON alguna fuente caída no es un mercado vacío: es una fuente que
 * no respondió. Antes la tarea solo estallaba si fallaban TODAS, pero los
 * scrapers sin fuentes configuradas "tienen éxito" devolviendo [], así que un
 * 429 de Overpass —la única fuente productiva en la mayoría de las plazas—
 * cerraba la tarea en 'completed' con 0 leads: idéntica a una plaza sin
 * negocios. Nadie la reintentaba y ensuciaba las métricas de mercado. Como
 * error entra en los reintentos de Inngest y en reconcileStuckTasks.
 */
export function shouldFailDiscovery(found: number, failed: number): boolean {
  return found === 0 && failed > 0;
}

interface SourceRunStat {
  status: "fulfilled" | "rejected" | "skipped";
  leads: number;
  error?: string;
}

interface DiscoveryResult {
  leads: NormalizedLead[];
  sources: PersistentDiscoverySource[];
  sourceStats: Record<string, SourceRunStat>;
  strategy: "osm_dense" | "directory_first";
}

async function runSourceBatch(
  sources: PersistentDiscoverySource[],
  params: DiscoveryParams,
  geoapifyParams: DiscoveryParams,
): Promise<{
  leads: NormalizedLead[];
  failures: unknown[];
  stats: Record<string, SourceRunStat>;
}> {
  const request = (source: PersistentDiscoverySource): Promise<NormalizedLead[]> => {
    switch (source) {
      case "openstreetmap": return overpassProvider.discover(params);
      case "geoapify":
        return geoapifyParams.bbox || (geoapifyParams.center && geoapifyParams.radiusKm)
          ? geoapifyProvider.discover(geoapifyParams)
          : Promise.resolve([]);
      case "structured_data": return structuredDataProvider.discover(params);
      case "chamber_directory": return chamberDirectoryProvider.discover(params);
      case "license_registry": return licenseRegistryProvider.discover(params);
      case "business_feed": return businessFeedProvider.discover(params);
    }
  };

  const settled = await Promise.allSettled(sources.map((source) => request(source)));
  const leads: NormalizedLead[] = [];
  const failures: unknown[] = [];
  const stats: Record<string, SourceRunStat> = {};
  settled.forEach((result, index) => {
    const source = sources[index];
    if (result.status === "fulfilled") {
      leads.push(...result.value);
      stats[source] = { status: "fulfilled", leads: result.value.length };
    } else {
      failures.push(result.reason);
      stats[source] = {
        status: "rejected",
        leads: 0,
        error: result.reason instanceof Error ? result.reason.message : String(result.reason),
      };
    }
  });
  return { leads, failures, stats };
}

async function discover(input: ScrapeTaskPayload): Promise<DiscoveryResult> {
  const params: DiscoveryParams = {
    industry: input.industry,
    country: input.country ?? "US",
    city: input.city,
    state: input.state,
    zip: input.zip,
    center: input.centerLat != null && input.centerLon != null
      ? { lat: input.centerLat, lon: input.centerLon }
      : undefined,
    radiusKm: input.radiusKm,
  };

  if (input.zip && !input.city && !params.center) {
    const bbox = await geocodeZip(input.zip, input.country ?? "US");
    if (!bbox) throw new Error(`No se pudo delimitar el ZIP ${input.zip}`);
    params.bbox = bbox;
  }

  const plan = buildDiscoveryPlan(params);

  // Overpass keeps the administrative area while Geoapify gets a separate
  // geocoded bbox; feeding that rectangle back into OSM would reintroduce
  // homonym and boundary errors.
  let geoapifyParams = params;
  if (
    plan.allSources.includes("geoapify") &&
    !params.bbox && !params.center && input.city
  ) {
    const cityBbox = await geocodeCity(input.city, input.state, input.country ?? "US");
    if (cityBbox) geoapifyParams = { ...params, bbox: cityBbox };
  }

  const primary = await runSourceBatch(plan.primary, params, geoapifyParams);
  const successful = [...primary.leads];
  const failures = [...primary.failures];
  const sourceStats: Record<string, SourceRunStat> = { ...primary.stats };
  const attempted = [...plan.primary];

  if (plan.fallback.length && successful.length < PERSISTENT_SOURCE_FALLBACK_THRESHOLD) {
    const fallback = await runSourceBatch(plan.fallback, params, geoapifyParams);
    successful.push(...fallback.leads);
    failures.push(...fallback.failures);
    Object.assign(sourceStats, fallback.stats);
    attempted.push(...plan.fallback);
  } else {
    for (const source of plan.fallback) sourceStats[source] = { status: "skipped", leads: 0 };
  }

  if (failures.length) {
    console.warn("[discover] fuentes caídas", {
      industry: input.industry,
      location: [input.city, input.state, input.zip].filter(Boolean).join(", "),
      failed: failures.length,
      total: attempted.length,
      errors: failures.map((failure) => failure instanceof Error ? failure.message : String(failure)),
    });
  }

  if (shouldFailDiscovery(successful.length, failures.length)) {
    throw failures[0] ?? new Error("Las fuentes de descubrimiento no respondieron");
  }

  return {
    leads: successful,
    sources: [...new Set(attempted)],
    sourceStats,
    strategy: plan.strategy,
  };
}

async function auditDiscoveredLeads(
  leads: NormalizedLead[],
  requirePhone: boolean,
  workspaceId: string,
  requireLatinoAudienceSignal = false,
): Promise<PreparedLead[]> {
  // Google Places remains a transient discovery surface. This fail-closed
  // guard prevents scripts or future callers from feeding live Maps content
  // into the persistent ingestion path.
  const persistable = leads.filter(isPersistableDiscoveryLead);
  // El nicho son PyMEs: las cadenas nacionales (Home Depot, Walmart, etc.)
  // se descartan antes de gastar auditorías o cupo de PageSpeed en ellas.
  const independents = persistable.filter((raw) => isSmallBusinessLead(raw));
  // Toda tarea (no solo el sweep "latino_construction") revisa evidencia
  // pública de audiencia latina/español, para captar el máximo público
  // latino posible en cualquier industria, no solo construcción.
  const preliminary = independents.map((raw) => {
    const signal = findLatinoAudienceSignal(raw.business_name, raw.raw_tags);
    return prepareLead(raw, null, signal);
  });
  // Skip businesses already captured within the dedup window before spending
  // audits/quota on them; this is the "no repeats within a month" guarantee.
  const ranked = await excludeRecentlySeen(dedupeAndRankLeads(preliminary), workspaceId);
  const auditLimit = Math.max(0, Math.min(50, Number(process.env.LEAD_AUDIT_LIMIT ?? "20")));
  const websites = ranked
    .filter((lead) => lead.normalizedWebsite)
    .sort((a, b) => Number(Boolean(a.normalizedPhone)) - Number(Boolean(b.normalizedPhone)))
    .slice(0, auditLimit);
  const auditByKey = new Map<string, AuditResult>();

  // 2 concurrent audits: 4 simultaneous PageSpeed calls were tripping the per-minute quota (429)
  for (let index = 0; index < websites.length; index += 2) {
    const batch = websites.slice(index, index + 2);
    const audits = await Promise.all(batch.map((lead) => runAudit(lead.normalizedWebsite)));
    audits.forEach((audit, offset) => auditByKey.set(batch[offset].entityKey, audit));
  }

  const enriched = ranked.map((lead) => {
    const audit = auditByKey.get(lead.entityKey) ?? null;
    const websitePhone = !lead.normalizedPhone ? audit?.publicPhone : null;
    const raw = websitePhone ? { ...lead.raw, phone: websitePhone } : lead.raw;
    // Señal latina v2: si el nombre no la delató pero el sitio sí atiende en
    // español, vale igual — es justamente el "Mike's Auto Repair" de dueño
    // latino con web bilingüe que la detección por nombre pierde.
    const enrichedLead = prepareLead(
      raw,
      audit,
      lead.latinoSignal ?? audit?.spanishSignal ?? null,
      websitePhone ? "official_website" : lead.phoneSource,
    );
    // excludeRecentlySeen may have resolved this capture to an older entity
    // whose durable key predates stronger data found by the website audit.
    // Keep that key so enrichment updates the existing row instead of
    // accidentally inserting a second entity under a new phone/domain key.
    return { ...enrichedLead, entityKey: lead.entityKey };
  });
  return filterLeadsForPersistence(
    dedupeAndRankLeads(enriched),
    requirePhone,
    requireLatinoAudienceSignal,
  );
}

export function isPersistableDiscoveryLead(lead: NormalizedLead): boolean {
  return lead.source !== "google_places";
}

// workspaceId es obligatorio: es parte de la clave de conflicto del upsert. Con
// él opcional, un lead sin subcuenta no deduplicaba contra nada (los NULL no
// colisionan en un índice único) y se insertaba repetido en cada corrida.
async function persistLead(taskId: string, lead: PreparedLead, workspaceId: string): Promise<string> {
  const sql = getSql();
  const category = lead.latinoSignal
    ? `${lead.raw.category} · ${lead.latinoSignal}`
    : lead.raw.category;
  const existingSources = lead.raw.raw_tags.entitySources;
  const entitySources = {
    ...(existingSources && typeof existingSources === "object" && !Array.isArray(existingSources)
      ? existingSources as Record<string, string>
      : {}),
    [lead.raw.source]: lead.raw.source_id,
  };
  const savedRows = await sql`
    INSERT INTO leads (
      task_id, source, name, normalized_name, dedupe_key, entity_key,
      canonical_domain, normalized_address, entity_sources, entity_source_keys,
      entity_resolution_version,
      phone, website, email, street, city, region, postal_code, address,
      phone_e164, phone_timezone,
      category, source_url, keyword, location, country, is_active,
      latitude, longitude, opportunity_score, website_fit_score,
      ads_fit_score, contactability_score, opportunity_band,
      score_breakdown, score_version, audit_data, source_metadata,
      audited_at, last_seen_at, updated_at, workspace_id
    ) VALUES (
      ${taskId}, ${lead.raw.source}, ${lead.raw.business_name}, ${lead.normalizedName},
      ${lead.entityKey}, ${lead.entityKey}, ${lead.identity.domain || null},
      ${lead.identity.normalizedAddress || null}, ${JSON.stringify(entitySources)}::jsonb,
      ${lead.identity.sourceKeys}::text[], 2,
      ${lead.normalizedPhone || null}, ${lead.normalizedWebsite || null}, ${lead.raw.email || null},
      ${lead.raw.address || null}, ${lead.raw.city || null}, ${lead.raw.state || null},
      ${lead.normalizedZip || null}, ${lead.raw.address || null},
      ${lead.normalizedPhone || null}, ${resolveLeadTimeZone(
        lead.raw.country,
        lead.raw.state,
        lead.raw.latitude ? Number(lead.raw.latitude) : null,
        lead.raw.longitude ? Number(lead.raw.longitude) : null,
        lead.raw.city,
      )},
      ${category || null},
      ${lead.raw.source === "openstreetmap" ? `https://www.openstreetmap.org/${lead.raw.source_id}` : null},
      ${lead.raw.industry}, ${[lead.raw.city, lead.raw.state].filter(Boolean).join(", ")},
      ${lead.raw.country}, true,
      ${lead.raw.latitude ? Number(lead.raw.latitude) : null},
      ${lead.raw.longitude ? Number(lead.raw.longitude) : null},
      ${lead.score.opportunityScore}, ${lead.score.websiteFitScore},
      ${lead.score.adsFitScore}, ${lead.score.contactabilityScore}, ${lead.score.priority},
      ${JSON.stringify(lead.score.scoreBreakdown)}::jsonb, 2,
      ${lead.audit ? JSON.stringify(lead.audit) : null}::jsonb,
      ${JSON.stringify({
        sourceId: lead.raw.source_id,
        rawTags: lead.raw.raw_tags,
        audienceLanguage: lead.latinoSignal ? "es" : null,
        languageSignal: lead.latinoSignal,
      })}::jsonb,
      ${lead.audit ? new Date() : null}, NOW(), NOW(),
      ${workspaceId}
    )
    ON CONFLICT (workspace_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO UPDATE SET
      name = COALESCE(NULLIF(EXCLUDED.name, ''), leads.name),
      normalized_name = COALESCE(NULLIF(EXCLUDED.normalized_name, ''), leads.normalized_name),
      phone = COALESCE(NULLIF(EXCLUDED.phone, ''), leads.phone),
      phone_e164 = COALESCE(NULLIF(EXCLUDED.phone_e164, ''), leads.phone_e164),
      phone_timezone = COALESCE(EXCLUDED.phone_timezone, leads.phone_timezone),
      website = COALESCE(NULLIF(EXCLUDED.website, ''), leads.website),
      email = COALESCE(NULLIF(EXCLUDED.email, ''), leads.email),
      street = COALESCE(NULLIF(EXCLUDED.street, ''), leads.street),
      address = COALESCE(NULLIF(EXCLUDED.address, ''), leads.address),
      city = COALESCE(NULLIF(EXCLUDED.city, ''), leads.city),
      region = COALESCE(NULLIF(EXCLUDED.region, ''), leads.region),
      postal_code = COALESCE(NULLIF(EXCLUDED.postal_code, ''), leads.postal_code),
      latitude = COALESCE(EXCLUDED.latitude, leads.latitude),
      longitude = COALESCE(EXCLUDED.longitude, leads.longitude),
      canonical_domain = COALESCE(NULLIF(EXCLUDED.canonical_domain, ''), leads.canonical_domain),
      normalized_address = COALESCE(NULLIF(EXCLUDED.normalized_address, ''), leads.normalized_address),
      entity_sources = COALESCE(leads.entity_sources, '{}'::jsonb) || EXCLUDED.entity_sources,
      entity_source_keys = ARRAY(
        SELECT DISTINCT source_key
        FROM unnest(leads.entity_source_keys || EXCLUDED.entity_source_keys) AS source_key
        ORDER BY source_key
      ),
      entity_resolution_version = EXCLUDED.entity_resolution_version,
      source_metadata = COALESCE(leads.source_metadata, '{}'::jsonb) || EXCLUDED.source_metadata,
      opportunity_score = GREATEST(leads.opportunity_score, EXCLUDED.opportunity_score),
      website_fit_score = GREATEST(leads.website_fit_score, EXCLUDED.website_fit_score),
      ads_fit_score = GREATEST(leads.ads_fit_score, EXCLUDED.ads_fit_score),
      contactability_score = GREATEST(leads.contactability_score, EXCLUDED.contactability_score),
      opportunity_band = CASE
        WHEN EXCLUDED.opportunity_score >= leads.opportunity_score THEN EXCLUDED.opportunity_band
        ELSE leads.opportunity_band
      END,
      score_breakdown = CASE
        WHEN EXCLUDED.opportunity_score >= leads.opportunity_score THEN EXCLUDED.score_breakdown
        ELSE leads.score_breakdown
      END,
      score_version = EXCLUDED.score_version,
      audit_data = COALESCE(EXCLUDED.audit_data, leads.audit_data),
      audited_at = COALESCE(EXCLUDED.audited_at, leads.audited_at),
      last_seen_at = NOW(),
      updated_at = NOW()
    RETURNING id
  `;
  const [saved] = savedRows as Array<Record<string, unknown>>;
  const leadId = String(saved.id);
  await sql`
    INSERT INTO task_leads (
      task_id, lead_id, business_name_snapshot, phone_snapshot,
      phone_source_snapshot, source_snapshot, captured_at
    ) VALUES (
      ${taskId}, ${leadId}, ${lead.raw.business_name}, ${lead.normalizedPhone || null},
      ${lead.phoneSource}, ${lead.raw.source}, ${new Date(lead.raw.captured_at)}
    )
    ON CONFLICT DO NOTHING
  `;
  return leadId;
}

/**
 * Runs already-discovered leads through the same chain-filter, dedupe,
 * audit, score and persist pipeline a live scrape task uses — for callers
 * that source NormalizedLeads outside the per-city discover() fan-out (e.g.
 * scripts/import-bulk-licenses.ts, which parses an entire state's license
 * file in one shot instead of querying per task).
 */
export async function ingestDiscoveredLeads(
  taskId: string,
  leads: NormalizedLead[],
  requirePhone = false,
  requireLatinoAudienceSignal = false,
): Promise<number> {
  const sql = getSql();
  const wsRows = await sql`SELECT workspace_id FROM scrape_tasks WHERE id = ${taskId} LIMIT 1`;
  const workspaceId = (wsRows[0] as Record<string, unknown> | undefined)?.workspace_id as string | null | undefined;
  // Fail-closed: sin subcuenta no se puede ni deduplicar ni guardar aislado, y
  // seguir adelante mezclaria inventario entre clientes.
  if (!workspaceId) throw new Error(`La tarea ${taskId} no tiene subcuenta asignada`);
  const ranked = await auditDiscoveredLeads(
    leads,
    requirePhone,
    workspaceId,
    requireLatinoAudienceSignal,
  );
  for (const lead of ranked) await persistLead(taskId, lead, workspaceId);
  return ranked.length;
}

export async function executeScrapeTask(taskId: string): Promise<TaskResult> {
  const sql = getSql();
  const existingRows = await sql`
    SELECT id, status, leads_count, request_payload
    FROM scrape_tasks
    WHERE id = ${taskId}
    LIMIT 1
  `;
  const [existing] = existingRows as Array<Record<string, unknown>>;
  if (!existing) throw new Error(`Tarea ${taskId} no existe`);
  if (existing.status === "completed") {
    return { taskId, leadsCount: Number(existing.leads_count ?? 0), status: "completed" };
  }

  const lockKey = `scrape:${taskId}`;
  const lockRows = await sql`
    INSERT INTO task_locks (lock_key, locked_at, expires_at)
    VALUES (${lockKey}, NOW(), NOW() + INTERVAL '15 minutes')
    ON CONFLICT (lock_key) DO UPDATE
    SET locked_at = NOW(), expires_at = NOW() + INTERVAL '15 minutes'
    WHERE task_locks.expires_at < NOW()
    RETURNING lock_key
  `;
  const [lock] = lockRows as Array<Record<string, unknown>>;
  if (!lock) throw new Error(`Tarea ${taskId} ya está en ejecución`);

  try {
    const input = existing.request_payload as unknown as ScrapeTaskPayload;
    await sql`
      UPDATE scrape_tasks
      SET status = 'running', attempt_count = attempt_count + 1,
          review_reason = NULL, finished_at = NULL
      WHERE id = ${taskId}
    `;
    const discovery = await discover(input);
    await sql`
      UPDATE scrape_tasks
      SET sources = ${discovery.sources},
          source_stats = ${JSON.stringify({ strategy: discovery.strategy, sources: discovery.sourceStats })}::jsonb
      WHERE id = ${taskId}
    `;
    await ingestDiscoveredLeads(
      taskId,
      discovery.leads,
      Boolean(input.requirePhone),
      Boolean(input.requireLatinoAudienceSignal),
    );

    const countRows = await sql`
      SELECT COUNT(*)::int AS count FROM task_leads WHERE task_id = ${taskId}
    `;
    const [countRow] = countRows as Array<Record<string, unknown>>;
    const leadsCount = Number(countRow.count ?? 0);
    await sql`
      UPDATE scrape_tasks
      SET status = 'completed', leads_count = ${leadsCount}, finished_at = NOW()
      WHERE id = ${taskId}
    `;
    return { taskId, leadsCount, status: "completed" };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await sql`
      UPDATE scrape_tasks
      SET status = 'error', review_reason = ${message}, finished_at = NOW()
      WHERE id = ${taskId}
    `;
    throw error;
  } finally {
    await sql`DELETE FROM task_locks WHERE lock_key = ${lockKey}`;
  }
}
