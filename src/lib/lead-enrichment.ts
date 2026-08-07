import { runAudit, type AuditResult } from "@/lib/audit";
import type { SocialProfiles } from "@/lib/audit/cheerio";
import { getSql } from "@/lib/db";
import { normalizeWebsite } from "@/lib/normalize";
import { findEmail } from "@/lib/providers/hunter";
import {
  mailboxVerificationStatus,
  verifyEmailMinimum,
  type EmailVerificationStatus,
} from "@/lib/contact/email-verification";

export type LeadPriority = "critical" | "high" | "medium" | "low";
export type EnrichmentStatus = "pending" | "processing" | "completed" | "failed";

export interface BasicLead {
  id: string;
  name: string;
  website?: string;
  phone?: string;
  address?: string;
  rating?: number;
  reviews_count?: number;
  category?: string;
  location?: string;
}

export interface EnrichedLead extends BasicLead {
  owner_email?: string;
  owner_name?: string;
  owner_position?: string;
  email_confidence?: number;
  email_verification_status?: EmailVerificationStatus;
  page_speed_score?: number;
  page_speed_issues: string[];
  has_ssl?: boolean;
  tech_stack: string[];
  has_cms?: boolean;
  social_profiles: SocialProfiles;
  pain_score: number;
  pain_signals: string[];
  recommended_service: string;
  priority: LeadPriority;
  enriched_at: Date;
  enrichment_status: EnrichmentStatus;
  cached?: boolean;
}

export interface PainScoreResult {
  score: number;
  signals: string[];
  recommended_service: string;
  priority: LeadPriority;
}

const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1_000;

const OBSOLETE_TECH = new Set(["adobe flash", "joomla", "drupal 7", "flash", "frontpage"]);

const NO_SERVICE_MATCH = "Auditoría digital gratuita";

interface PainRule {
  /** Puntos que suma CADA hallazgo de esta regla. */
  points: number;
  /**
   * Servicio a vender si esta es la regla más grave que encontró algo. La
   * prioridad es el orden de PAIN_RULES: gana la primera que dispare.
   */
  service?: string;
  /** Cero o más señales. Varias (tech obsoleta) suman `points` cada una. */
  find(lead: Partial<EnrichedLead>): string[];
}

/**
 * Orden = prioridad comercial. Mover una regla hacia arriba la vuelve el
 * servicio recomendado preferente; los puntos son independientes del orden.
 */
const PAIN_RULES: PainRule[] = [
  {
    points: 50,
    service: "Desarrollo web completo",
    find: (l) => (l.website ? [] : ["Sin sitio web"]),
  },
  {
    points: 30,
    service: "Optimización de velocidad web",
    find: (l) =>
      l.page_speed_score !== undefined && l.page_speed_score < 50
        ? [`Web muy lenta (${l.page_speed_score}/100)`]
        : [],
  },
  {
    points: 15,
    service: "Optimización web",
    find: (l) =>
      l.page_speed_score !== undefined && l.page_speed_score >= 50 && l.page_speed_score < 70
        ? [`Web lenta (${l.page_speed_score}/100)`]
        : [],
  },
  {
    points: 20,
    service: "Seguridad web + SSL",
    find: (l) => (l.has_ssl === false ? ["Sin certificado de seguridad (SSL)"] : []),
  },
  {
    points: 10,
    find: (l) => (l.owner_email ? [] : ["No se encontró email de contacto directo"]),
  },
  {
    points: 25,
    service: "Rediseño web moderno",
    find: (l) =>
      (l.tech_stack ?? [])
        .filter((tech) => OBSOLETE_TECH.has(tech.toLowerCase()))
        .map((tech) => `Tecnología obsoleta: ${tech}`),
  },
  {
    points: 15,
    service: "Migración a CMS moderno",
    find: (l) =>
      l.has_cms === false && l.website ? ["Web sin sistema de gestión de contenido"] : [],
  },
  {
    points: 20,
    service: "Gestión de reputación digital",
    find: (l) =>
      l.rating !== undefined && l.rating < 3.5 && (l.reviews_count ?? 0) > 5
        ? [`Reputación baja en Google (${l.rating}/5)`]
        : [],
  },
  {
    points: 10,
    service: "Marketing de reputación y reviews",
    find: (l) =>
      l.reviews_count !== undefined && l.reviews_count < 10
        ? ["Poca presencia en reseñas online"]
        : [],
  },
  {
    points: 10,
    service: "Gestión de redes sociales",
    find: (l) =>
      l.social_profiles &&
      !l.social_profiles.facebook &&
      !l.social_profiles.instagram &&
      !l.social_profiles.linkedin
        ? ["Sin presencia en redes sociales detectada"]
        : [],
  },
  {
    points: 5,
    find: (l) =>
      l.website && !l.owner_email ? ["Web existe pero es difícil contactar al dueño"] : [],
  },
];

function painPriority(score: number): LeadPriority {
  if (score >= 70) return "critical";
  if (score >= 50) return "high";
  if (score >= 30) return "medium";
  return "low";
}

export function calculatePainScore(lead: Partial<EnrichedLead>): PainScoreResult {
  const signals: string[] = [];
  let score = 0;
  let recommended_service = "";

  for (const rule of PAIN_RULES) {
    const found = rule.find(lead);
    if (!found.length) continue;
    score += rule.points * found.length;
    signals.push(...found);
    if (!recommended_service && rule.service) recommended_service = rule.service;
  }

  // ponytail: el techo de señales suma 195, así que a partir de ~100 los puntos
  // dejan de discriminar y todo lead muy dañado empata en 100. Repartir los
  // pesos para que sumen 100 cambiaría el score de los leads ya guardados, así
  // que se deja como está; tocarlo pide re-scorear la base entera.
  const boundedScore = Math.min(score, 100);
  return { score: boundedScore, signals, recommended_service: recommended_service || NO_SERVICE_MATCH, priority: painPriority(boundedScore) };
}

export function pageSpeedIssues(audit: AuditResult): string[] {
  const issues: string[] = [];
  if (audit.lcpMs != null && audit.lcpMs > 2_500) issues.push(`LCP alto (${(audit.lcpMs / 1_000).toFixed(1)} s)`);
  if (audit.cls != null && audit.cls > 0.1) issues.push(`CLS alto (${audit.cls.toFixed(3)})`);
  if (audit.fidMs != null && audit.fidMs > 100) issues.push(`FID alto (${audit.fidMs} ms)`);
  if (audit.tbtMs != null && audit.tbtMs > 200) issues.push(`TBT alto (${audit.tbtMs} ms)`);
  if (audit.isMobileFriendly === false) issues.push("La página no está optimizada para móvil");
  if (audit.httpStatus != null && audit.httpStatus >= 400) issues.push(`El sitio respondió con HTTP ${audit.httpStatus}`);
  return issues;
}

function domainOf(website: string): string | null {
  try {
    return new URL(website).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return null;
  }
}

function techFromAudit(audit: AuditResult): string[] {
  const tech = audit.techStack ?? {};
  const technologies = Array.isArray(tech.technologies)
    ? tech.technologies.filter((value): value is string => typeof value === "string")
    : [];
  const cms = typeof tech.cms === "string" ? tech.cms : null;
  return [...new Set([...(cms ? [cms] : []), ...technologies])];
}

export async function enrichLead(
  lead: BasicLead,
  existingAudit: AuditResult | null = null,
  // A qué subcuenta se le carga el crédito de Hunter. null gasta contra la
  // cuota global, así que los callers con subcuenta deben pasarla.
  workspaceId: string | null = null,
): Promise<EnrichedLead> {
  const website = normalizeWebsite(lead.website);
  const domain = website ? domainOf(website) : null;
  const [audit, hunter] = await Promise.all([
    website ? (existingAudit ?? runAudit(website)) : Promise.resolve(null),
    domain ? findEmail(domain, workspaceId) : Promise.resolve(null),
  ]);
  const minimumEmail = hunter?.email ? await verifyEmailMinimum(hunter.email) : null;
  const emailVerificationStatus = minimumEmail
    ? mailboxVerificationStatus(hunter?.verificationStatus, minimumEmail)
    : undefined;

  const techStack = audit ? techFromAudit(audit) : [];
  const cms = audit?.techStack && typeof audit.techStack.cms === "string" ? audit.techStack.cms : null;
  const partial: Partial<EnrichedLead> = {
    ...lead,
    website: website || undefined,
    owner_email: minimumEmail?.status === "invalid" ? undefined : minimumEmail?.email,
    owner_name: hunter?.name ?? undefined,
    owner_position: hunter?.position ?? undefined,
    email_confidence: hunter?.confidence ?? undefined,
    email_verification_status: emailVerificationStatus,
    page_speed_score: audit?.perfScore != null ? Math.round(audit.perfScore * 100) : undefined,
    page_speed_issues: audit ? pageSpeedIssues(audit) : [],
    has_ssl: website ? (audit?.hasHttps ?? false) : undefined,
    tech_stack: techStack,
    has_cms: website ? Boolean(cms) : undefined,
    social_profiles: audit?.socialProfiles ?? {},
  };
  const pain = calculatePainScore(partial);
  return {
    ...lead,
    website: website || undefined,
    owner_email: partial.owner_email,
    owner_name: partial.owner_name,
    owner_position: partial.owner_position,
    email_confidence: partial.email_confidence,
    email_verification_status: partial.email_verification_status,
    page_speed_score: partial.page_speed_score,
    page_speed_issues: partial.page_speed_issues ?? [],
    has_ssl: partial.has_ssl,
    tech_stack: techStack,
    has_cms: partial.has_cms,
    social_profiles: partial.social_profiles ?? {},
    pain_score: pain.score,
    pain_signals: pain.signals,
    recommended_service: pain.recommended_service,
    priority: pain.priority,
    enriched_at: new Date(),
    enrichment_status: "completed",
  };
}

function basicLeadFromRow(row: Record<string, unknown>): BasicLead {
  return {
    id: String(row.id),
    name: String(row.name),
    website: row.website ? String(row.website) : undefined,
    phone: row.phone ? String(row.phone) : undefined,
    address: row.address ? String(row.address) : undefined,
    rating: row.rating == null ? undefined : Number(row.rating),
    reviews_count: row.reviews_count == null ? undefined : Number(row.reviews_count),
    category: row.category ? String(row.category) : undefined,
    location: row.location ? String(row.location) : undefined,
  };
}

function cachedLeadFromRow(row: Record<string, unknown>): EnrichedLead {
  const basic = basicLeadFromRow(row);
  return {
    ...basic,
    owner_email: row.owner_email ? String(row.owner_email) : undefined,
    owner_name: row.owner_name ? String(row.owner_name) : undefined,
    owner_position: row.owner_position ? String(row.owner_position) : undefined,
    email_confidence: row.email_confidence == null ? undefined : Number(row.email_confidence),
    email_verification_status: (row.email_verification_status ?? "unverified") as EmailVerificationStatus,
    page_speed_score: row.page_speed_score == null ? undefined : Number(row.page_speed_score),
    page_speed_issues: Array.isArray(row.page_speed_issues) ? row.page_speed_issues.filter((v): v is string => typeof v === "string") : [],
    has_ssl: row.has_ssl == null ? undefined : Boolean(row.has_ssl),
    tech_stack: Array.isArray(row.tech_stack) ? row.tech_stack.filter((v): v is string => typeof v === "string") : [],
    has_cms: row.has_cms == null ? undefined : Boolean(row.has_cms),
    social_profiles: (row.social_profiles && typeof row.social_profiles === "object" ? row.social_profiles : {}) as SocialProfiles,
    pain_score: Number(row.pain_score ?? 0),
    pain_signals: Array.isArray(row.pain_signals) ? row.pain_signals.filter((v): v is string => typeof v === "string") : [],
    recommended_service: String(row.recommended_service ?? "Auditoría digital gratuita"),
    priority: (row.priority ?? "low") as LeadPriority,
    enriched_at: new Date(String(row.enriched_at)),
    enrichment_status: "completed",
    cached: true,
  };
}

function recentAuditFromRow(row: Record<string, unknown>): AuditResult | null {
  if (!row.audit_data || typeof row.audit_data !== "object" || !row.audited_at) return null;
  const auditedAt = new Date(String(row.audited_at));
  if (!Number.isFinite(auditedAt.getTime()) || Date.now() - auditedAt.getTime() >= CACHE_TTL_MS) return null;

  const audit = row.audit_data as Partial<AuditResult>;
  if (typeof audit.hasWebsite !== "boolean" || typeof audit.hasHttps !== "boolean") return null;
  return audit as AuditResult;
}

// workspaceId es obligatorio a proposito: cuando era opcional, los callers lo
// omitian sin que el compilador dijera nada y enriquecian leads de cualquier
// subcuenta. Si hace falta un caller sin sesion, que resuelva el workspace del
// lead antes de llamar, no que lo omita.
export async function enrichLeadById(
  leadId: string,
  force = false,
  workspaceId: string,
): Promise<EnrichedLead> {
  if (!/^\d+$/.test(leadId)) throw new Error("Invalid lead id");
  const sql = getSql();
  const rows = await sql`
    SELECT * FROM leads WHERE id = ${leadId} AND workspace_id = ${workspaceId} LIMIT 1
  `;
  const [row] = rows as Array<Record<string, unknown>>;
  if (!row) throw new Error("Lead not found");

  const enrichedAt = row.enriched_at ? new Date(String(row.enriched_at)) : null;
  if (!force && row.enrichment_status === "completed" && enrichedAt && Date.now() - enrichedAt.getTime() < CACHE_TTL_MS) {
    return cachedLeadFromRow(row);
  }

  const claimed = await sql`
    UPDATE leads
    SET enrichment_status = 'processing', enrichment_error = NULL, updated_at = NOW()
    WHERE id = ${leadId}
      AND workspace_id = ${workspaceId}
      AND (enrichment_status <> 'processing' OR updated_at < NOW() - INTERVAL '10 minutes')
    RETURNING id
  `;
  if (!(claimed as unknown[]).length) throw new Error("Lead enrichment is already processing");

  try {
    // The discovery pipeline already audits a bounded number of websites. Reusing
    // that fresh result avoids paying PageSpeed twice while Hunter still runs.
    const enriched = await enrichLead(basicLeadFromRow(row), recentAuditFromRow(row), workspaceId);
    // Todo lo que se sabe se conserva: un re-enriquecimiento que no encuentra
    // nada (sin crédito de Hunter, PageSpeed caído, timeout) NO puede borrar el
    // email del dueño que costó un crédito hace un mes. Antes escribía cada
    // campo directo, así que cada corrida fallida vaciaba datos buenos — y el
    // cron de reposición corre cada 10 minutos, o sea que se aplicaba solo.
    // `pain_*` y `recommended_service` sí se sobrescriben siempre: son la
    // evaluación vigente, no un dato acumulado.
    await sql`
      UPDATE leads SET
        website = COALESCE(${enriched.website ?? null}, website),
        owner_email = COALESCE(${enriched.owner_email ?? null}, owner_email),
        owner_name = COALESCE(${enriched.owner_name ?? null}, owner_name),
        owner_position = COALESCE(${enriched.owner_position ?? null}, owner_position),
        email_confidence = COALESCE(${enriched.email_confidence ?? null}, email_confidence),
        email_verification_status = COALESCE(
          ${enriched.email_verification_status ?? null},
          email_verification_status
        ),
        email_verification_source = COALESCE(
          ${enriched.email_verification_status ? "hunter+dns_mx" : null},
          email_verification_source
        ),
        email_verified_at = CASE
          WHEN ${enriched.email_verification_status ?? null} = 'verified' THEN NOW()
          ELSE email_verified_at
        END,
        email_enrichment_status = CASE
          WHEN ${enriched.email_verification_status ?? null} = 'invalid' THEN 'invalid'
          WHEN ${Boolean(enriched.owner_email)} THEN 'completed'
          ELSE email_enrichment_status
        END,
        email_enrichment_error = NULL,
        page_speed_score = COALESCE(${enriched.page_speed_score ?? null}, page_speed_score),
        page_speed_issues = COALESCE(
          NULLIF(${JSON.stringify(enriched.page_speed_issues)}::jsonb, '[]'::jsonb),
          page_speed_issues
        ),
        has_ssl = COALESCE(${enriched.has_ssl ?? null}, has_ssl),
        tech_stack = COALESCE(
          NULLIF(${JSON.stringify(enriched.tech_stack)}::jsonb, '[]'::jsonb),
          tech_stack
        ),
        has_cms = COALESCE(${enriched.has_cms ?? null}, has_cms),
        social_profiles = COALESCE(
          NULLIF(${JSON.stringify(enriched.social_profiles)}::jsonb, '{}'::jsonb),
          social_profiles
        ),
        pain_score = ${enriched.pain_score},
        pain_signals = ${JSON.stringify(enriched.pain_signals)}::jsonb,
        recommended_service = ${enriched.recommended_service},
        priority = ${enriched.priority},
        enriched_at = ${enriched.enriched_at},
        enrichment_status = 'completed',
        enrichment_error = NULL,
        updated_at = NOW()
      WHERE id = ${leadId} AND workspace_id = ${workspaceId}
    `;
    return enriched;
  } catch (error) {
    const message = (error instanceof Error ? error.message : "Unknown enrichment error").slice(0, 500);
    await sql`
      UPDATE leads
      SET enrichment_status = 'failed', enrichment_error = ${message}, updated_at = NOW()
      WHERE id = ${leadId} AND workspace_id = ${workspaceId}
    `;
    throw error;
  }
}
