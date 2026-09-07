import { randomUUID } from "node:crypto";
import { getSql } from "@/lib/db";

/**
 * Empuja los leads más calientes al marcador (Call-tracker).
 *
 * Reutiliza el mismo criterio y el mismo mecanismo de reserva que la
 * exportación `format=call`: teléfono en E.164, `dnc_status = 'clear'`,
 * `outreach_status = 'not_contacted'`, y `outreach_batch_id` +
 * `outreach_reserved_at` para que dos ejecuciones simultáneas no entreguen el
 * mismo lead dos veces. La reserva caduca sola, así que un envío que falle a
 * mitad devuelve los leads al pool en lugar de perderlos.
 */

/** Igual que la exportación: una reserva sin usar vuelve al pool a las 48 h. */
const RESERVATION_TTL_HOURS = 48;

/**
 * E.164 con clase de carácter en vez de `\+`.
 *
 * La barra invertida no sobrevive el viaje: en un template literal `\\+` se
 * convierte en `\+`, y el servidor acaba compilando `^+`, que es un cuantificador
 * sin operando y aborta la consulta entera. `[+]` no necesita escaparse y dice
 * exactamente lo mismo.
 */
const E164_PATTERN = "^[+][1-9][0-9]{7,14}$";

/**
 * El único workspace que puede alimentar el marcador.
 *
 * `Cluster` y `MAO AGENCY` son empresas clientes que PAGAN por estos leads:
 * marcarlos sería llamar en frío al material que les vendemos. Por eso el
 * workspace no llega nunca por parámetro — se fija aquí y se valida contra la
 * base, y ante cualquier duda no se entrega nada.
 */
export const DIALER_WORKSPACE_SLUG = "fds-uk";

export interface QueuedLead {
  externalId: string;
  firstName: string | null;
  lastName: string | null;
  companyName: string | null;
  phone: string;
  email: string | null;
  timezone: string | null;
  country: string | null;
  region: string | null;
  notes: string | null;
  segment: string;
  score: number;
  brief: {
    website: string | null;
    category: string | null;
    street: string | null;
    city: string | null;
    region: string | null;
    postalCode: string | null;
    country: string | null;
    band: string | null;
    opportunityScore: number;
    websiteFitScore: number;
    adsFitScore: number;
    contactabilityScore: number;
    painScore: number;
    pageSpeedScore: number | null;
    pageSpeedIssues: string[];
    hasSsl: boolean | null;
    hasCms: boolean | null;
    recommendedService: string;
    painSignals: string[];
    rating: number | null;
    reviewsCount: number | null;
    ownerName: string | null;
    ownerEmail: string | null;
    ownerPosition: string | null;
    provider: string | null;
    searchKeyword: string | null;
    searchLocation: string | null;
    capturedAt: string | null;
    sourceUrl: string | null;
  };
}

export interface ReserveResult {
  batchId: string;
  workspaceId: string;
  leads: QueuedLead[];
}

function splitName(full: string | null): { first: string | null; last: string | null } {
  const parts = String(full ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: null, last: null };
  return { first: parts[0], last: parts.slice(1).join(" ") || null };
}

function text(value: unknown): string | null {
  const result = typeof value === "string" ? value.trim() : "";
  return result || null;
}

function number(value: unknown): number {
  const result = Number(value);
  return Number.isFinite(result) ? result : 0;
}

function nullableNumber(value: unknown): number | null {
  return value == null || value === "" ? null : number(value);
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function serviceFor(row: Record<string, unknown>): string {
  const explicit = text(row.recommended_service);
  if (explicit) return explicit;

  const scored = text(object(row.score_breakdown).recommended_service);
  return scored === "ads" ? "Campañas de Google Ads" : "Sitio web profesional";
}

/**
 * Uses only an explicit source/search-language signal. A business name is not
 * evidence of ethnicity or preferred language and must never classify a lead.
 */
function segmentFor(row: Record<string, unknown>): string {
  const metadata = object(row.source_metadata);
  const rawTags = object(metadata.rawTags);
  const audience = `${text(metadata.audienceLanguage) ?? ""} ${text(metadata.languageSignal) ?? ""}`;
  const matchedQuery = text(rawTags.matchedQuery) ?? "";

  return /(^|\s)(es|spanish|español)(\s|$)/i.test(audience) ||
    /\b(latino|hispanic|spanish[- ]speaking|en español)\b/i.test(matchedQuery)
    ? "LATINO"
    : "GENERAL";
}

/** Maps one stored lead into the complete agent context accepted by Call Tracker. */
export function queuedLeadFromRow(row: Record<string, unknown>): QueuedLead {
  const owner = splitName(text(row.owner_name));
  const business = text(row.name);
  const website = text(row.website);
  const service = serviceFor(row);
  const metadata = object(row.source_metadata);
  const rawTags = object(metadata.rawTags);
  const painSignals = stringList(row.pain_signals);

  if (!website && !painSignals.some((signal) => /sin sitio|no tiene sitio/i.test(signal))) {
    painSignals.unshift("No tiene sitio web");
  }

  const capturedAt =
    row.created_at instanceof Date
      ? row.created_at.toISOString()
      : text(row.created_at);

  return {
    externalId: String(row.id),
    firstName: owner.first ?? business,
    lastName: owner.last,
    companyName: business,
    phone: String(row.phone_e164),
    email: text(row.owner_email) ?? text(row.email),
    timezone: text(row.phone_timezone),
    country: text(row.country),
    region: text(row.region),
    notes:
      [service, text(row.category), text(row.city), text(row.region), text(row.country)]
        .filter(Boolean)
        .join(" · ") || null,
    segment: segmentFor(row),
    score: number(row.opportunity_score),
    brief: {
      website,
      category: text(row.category),
      street: text(row.street),
      city: text(row.city),
      region: text(row.region),
      postalCode: text(row.postal_code),
      country: text(row.country),
      band: text(row.opportunity_band),
      opportunityScore: number(row.opportunity_score),
      websiteFitScore: number(row.website_fit_score),
      adsFitScore: number(row.ads_fit_score),
      contactabilityScore: number(row.contactability_score),
      painScore: number(row.pain_score),
      pageSpeedScore: nullableNumber(row.page_speed_score),
      pageSpeedIssues: stringList(row.page_speed_issues),
      hasSsl: typeof row.has_ssl === "boolean" ? row.has_ssl : null,
      hasCms: typeof row.has_cms === "boolean" ? row.has_cms : null,
      recommendedService: service,
      painSignals,
      rating: nullableNumber(row.rating),
      reviewsCount: nullableNumber(row.reviews_count),
      ownerName: text(row.owner_name),
      ownerEmail: text(row.owner_email),
      ownerPosition: text(row.owner_position),
      provider: text(row.source),
      searchKeyword: text(row.keyword),
      searchLocation: text(row.location),
      capturedAt,
      sourceUrl: text(rawTags.googleMapsUri) ?? text(row.source_url),
    },
  };
}

/**
 * Reserva hasta `limit` leads calientes y los devuelve listos para el marcador.
 *
 * `dryRun` hace la selección sin escribir la reserva, para poder mirar qué
 * saldría antes de mover nada.
 */
export async function reserveHotLeadsForDialer(input: {
  limit: number;
  dryRun?: boolean;
}): Promise<ReserveResult> {
  const sql = getSql();
  const batchId = randomUUID();

  const [workspace] = await sql`
    select id from workspaces where slug = ${DIALER_WORKSPACE_SLUG} limit 1
  `;

  // Fallar cerrado: sin workspace identificado no se entrega ningún lead, en
  // vez de caer a "todos los workspaces" y filtrar leads de un cliente.
  if (!workspace) {
    throw new Error(
      `No existe el workspace '${DIALER_WORKSPACE_SLUG}'; no se entregan leads`
    );
  }

  const workspaceId = workspace.id as string;

  // Devuelve al pool las reservas que nadie llegó a usar.
  await sql`
    UPDATE leads
       SET outreach_batch_id = NULL,
           outreach_reserved_at = NULL
     WHERE workspace_id = ${workspaceId}
       AND outreach_status = 'not_contacted'
       AND outreach_reserved_at IS NOT NULL
       AND outreach_reserved_at < NOW() - make_interval(hours => ${RESERVATION_TTL_HOURS})
  `;

  const rows = await sql`
    SELECT id, name, phone_e164, email, owner_name, owner_email,
           owner_position, phone_timezone, street, city, region, postal_code,
           country, website, category, source, source_url, source_metadata,
           keyword, location, created_at, recommended_service,
           opportunity_score, opportunity_band, website_fit_score,
           ads_fit_score, contactability_score, score_breakdown,
           pain_score, pain_signals, page_speed_score, page_speed_issues,
           has_ssl, has_cms, rating, reviews_count
      FROM leads
     WHERE workspace_id = ${workspaceId}
       AND opportunity_band = 'hot'
       AND outreach_status = 'not_contacted'
       AND dnc_status = 'clear'
       AND outreach_batch_id IS NULL
       AND phone_e164 ~ ${E164_PATTERN}
     ORDER BY opportunity_score DESC, pain_score DESC, created_at ASC
     LIMIT ${input.limit}
  `;

  if (!input.dryRun && rows.length > 0) {
    // Reservado sólo si sigue libre: dos ejecuciones a la vez no pueden
    // llevarse el mismo lead.
    await sql`
      UPDATE leads
         SET outreach_batch_id = ${batchId},
             outreach_reserved_at = NOW(),
             outreach_channel = 'call'
       WHERE id = ANY(${rows.map((row) => row.id)}::bigint[])
         AND outreach_batch_id IS NULL
    `;
  }

  return {
    batchId,
    workspaceId,
    leads: rows.map((row) => queuedLeadFromRow(row)),
  };
}

/** Marca como contactados los leads que el marcador aceptó. */
export async function markBatchAccepted(batchId: string): Promise<number> {
  const sql = getSql();

  const rows = await sql`
    UPDATE leads
       SET outreach_status = 'contacted',
           last_contacted_at = NOW()
     WHERE outreach_batch_id = ${batchId}
       AND outreach_status = 'not_contacted'
    RETURNING id
  `;

  return rows.length;
}

/** Libera un lote cuando el envío falló, para que vuelva a la cola ya. */
export async function releaseBatch(batchId: string): Promise<number> {
  const sql = getSql();

  const rows = await sql`
    UPDATE leads
       SET outreach_batch_id = NULL,
           outreach_reserved_at = NULL
     WHERE outreach_batch_id = ${batchId}
    RETURNING id
  `;

  return rows.length;
}
