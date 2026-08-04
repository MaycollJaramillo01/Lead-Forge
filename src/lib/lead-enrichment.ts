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

export function calculatePainScore(lead: Partial<EnrichedLead>): PainScoreResult {
  let score = 0;
  const signals: string[] = [];
  let recommended_service = "";

  if (!lead.website) {
    score += 50;
    signals.push("Sin sitio web");
    recommended_service = "Desarrollo web completo";
  }
  if (lead.page_speed_score !== undefined && lead.page_speed_score < 50) {
    score += 30;
    signals.push(`Web muy lenta (${lead.page_speed_score}/100)`);
    if (!recommended_service) recommended_service = "Optimización de velocidad web";
  } else if (lead.page_speed_score !== undefined && lead.page_speed_score < 70) {
    score += 15;
    signals.push(`Web lenta (${lead.page_speed_score}/100)`);
    if (!recommended_service) recommended_service = "Optimización web";
  }
  if (lead.has_ssl === false) {
    score += 20;
    signals.push("Sin certificado de seguridad (SSL)");
    if (!recommended_service) recommended_service = "Seguridad web + SSL";
  }
  if (!lead.owner_email) {
    score += 10;
    signals.push("No se encontró email de contacto directo");
  }

  const oldTech = new Set(["adobe flash", "joomla", "drupal 7", "flash", "frontpage"]);
  for (const tech of lead.tech_stack ?? []) {
    if (oldTech.has(tech.toLowerCase())) {
      score += 25;
      signals.push(`Tecnología obsoleta: ${tech}`);
      if (!recommended_service) recommended_service = "Rediseño web moderno";
    }
  }
  if (lead.has_cms === false && lead.website) {
    score += 15;
    signals.push("Web sin sistema de gestión de contenido");
    if (!recommended_service) recommended_service = "Migración a CMS moderno";
  }
  if (lead.rating !== undefined && lead.rating < 3.5 && (lead.reviews_count ?? 0) > 5) {
    score += 20;
    signals.push(`Reputación baja en Google (${lead.rating}/5)`);
    if (!recommended_service) recommended_service = "Gestión de reputación digital";
  }
  if (lead.reviews_count !== undefined && lead.reviews_count < 10) {
    score += 10;
    signals.push("Poca presencia en reseñas online");
    if (!recommended_service) recommended_service = "Marketing de reputación y reviews";
  }
  if (lead.social_profiles && !lead.social_profiles.facebook && !lead.social_profiles.instagram && !lead.social_profiles.linkedin) {
    score += 10;
    signals.push("Sin presencia en redes sociales detectada");
    if (!recommended_service) recommended_service = "Gestión de redes sociales";
  }
  if (lead.website && !lead.owner_email) {
    score += 5;
    signals.push("Web existe pero es difícil contactar al dueño");
  }
  if (!recommended_service) recommended_service = "Auditoría digital gratuita";

  const boundedScore = Math.min(score, 100);
  const priority: LeadPriority = boundedScore >= 70
    ? "critical"
    : boundedScore >= 50
      ? "high"
      : boundedScore >= 30
        ? "medium"
        : "low";
  return { score: boundedScore, signals, recommended_service, priority };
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
): Promise<EnrichedLead> {
  const website = normalizeWebsite(lead.website);
  const domain = website ? domainOf(website) : null;
  const [audit, hunter] = await Promise.all([
    website ? (existingAudit ?? runAudit(website)) : Promise.resolve(null),
    domain ? findEmail(domain) : Promise.resolve(null),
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

export async function enrichLeadById(leadId: string, force = false, workspaceId?: string): Promise<EnrichedLead> {
  if (!/^\d+$/.test(leadId)) throw new Error("Invalid lead id");
  const sql = getSql();
  const rows = workspaceId
    ? await sql`SELECT * FROM leads WHERE id = ${leadId} AND workspace_id = ${workspaceId} LIMIT 1`
    : await sql`SELECT * FROM leads WHERE id = ${leadId} LIMIT 1`;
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
      AND (enrichment_status <> 'processing' OR updated_at < NOW() - INTERVAL '10 minutes')
    RETURNING id
  `;
  if (!(claimed as unknown[]).length) throw new Error("Lead enrichment is already processing");

  try {
    // The discovery pipeline already audits a bounded number of websites. Reusing
    // that fresh result avoids paying PageSpeed twice while Hunter still runs.
    const enriched = await enrichLead(basicLeadFromRow(row), recentAuditFromRow(row));
    await sql`
      UPDATE leads SET
        website = COALESCE(${enriched.website ?? null}, website),
        owner_email = ${enriched.owner_email ?? null},
        owner_name = ${enriched.owner_name ?? null},
        owner_position = ${enriched.owner_position ?? null},
        email_confidence = ${enriched.email_confidence ?? null},
        email_verification_status = ${enriched.email_verification_status ?? "unverified"},
        email_verification_source = ${enriched.email_verification_status ? "hunter+dns_mx" : null},
        email_verified_at = ${enriched.email_verification_status === "verified" ? new Date() : null},
        email_enrichment_status = CASE
          WHEN ${enriched.email_verification_status ?? null} = 'invalid' THEN 'invalid'
          WHEN ${Boolean(enriched.owner_email)} THEN 'completed'
          ELSE email_enrichment_status
        END,
        email_enrichment_error = NULL,
        page_speed_score = ${enriched.page_speed_score ?? null},
        page_speed_issues = ${JSON.stringify(enriched.page_speed_issues)}::jsonb,
        has_ssl = ${enriched.has_ssl ?? null},
        tech_stack = ${JSON.stringify(enriched.tech_stack)}::jsonb,
        has_cms = ${enriched.has_cms ?? null},
        social_profiles = ${JSON.stringify(enriched.social_profiles)}::jsonb,
        pain_score = ${enriched.pain_score},
        pain_signals = ${JSON.stringify(enriched.pain_signals)}::jsonb,
        recommended_service = ${enriched.recommended_service},
        priority = ${enriched.priority},
        enriched_at = ${enriched.enriched_at},
        enrichment_status = 'completed',
        enrichment_error = NULL,
        updated_at = NOW()
      WHERE id = ${leadId}
    `;
    return enriched;
  } catch (error) {
    const message = (error instanceof Error ? error.message : "Unknown enrichment error").slice(0, 500);
    await sql`
      UPDATE leads
      SET enrichment_status = 'failed', enrichment_error = ${message}, updated_at = NOW()
      WHERE id = ${leadId}
    `;
    throw error;
  }
}
