import { getSql } from "@/lib/db";
import {
  mailboxVerificationStatus,
  verifyEmailMinimum,
  type EmailVerificationStatus,
  type MinimumEmailVerification,
} from "@/lib/contact/email-verification";
import {
  findEmail,
  HunterRetryableError,
  type HunterResult,
} from "@/lib/providers/hunter";

export interface EmailBatchCandidate {
  id: string;
  name: string;
  website: string | null;
  email: string | null;
  ownerEmail: string | null;
  attempts: number;
  /** Subcuenta dueña del lead; viaja con el candidato para que cada UPDATE
   *  posterior siga acotado aunque el lote se procese fuera de una sesión. */
  workspaceId: string;
}

export interface EmailBatchUpdate {
  state: "completed" | "not_found" | "retryable" | "invalid" | "pending";
  email?: string | null;
  ownerName?: string | null;
  ownerPosition?: string | null;
  confidence?: number | null;
  verificationStatus?: EmailVerificationStatus;
  verificationSource?: string | null;
  error?: string | null;
  nextAttemptAt?: Date | null;
}

export interface EmailBatchSummary {
  selected: number;
  hunterAttempted: number;
  found: number;
  verified: number;
  mxValid: number;
  risky: number;
  invalid: number;
  notFound: number;
  retryable: number;
  pending: number;
  budgetExhausted: boolean;
}

export interface EmailBatchDependencies {
  findEmail(domain: string, workspaceId: string | null): Promise<HunterResult>;
  verifyMinimum(email: string): Promise<MinimumEmailVerification>;
  mark(candidate: EmailBatchCandidate, update: EmailBatchUpdate): Promise<void>;
  release(candidates: EmailBatchCandidate[], reason: string, nextAttemptAt?: Date): Promise<void>;
}

function domainOf(website: string | null): string | null {
  if (!website) return null;
  try {
    const normalized = /^https?:\/\//i.test(website) ? website : `https://${website}`;
    return new URL(normalized).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return null;
  }
}

function retryAt(attempts: number, now = new Date()): Date {
  const minutes = Math.min(24 * 60, 15 * 2 ** Math.max(0, Math.min(attempts - 1, 6)));
  return new Date(now.getTime() + minutes * 60_000);
}

function nextMonth(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 5));
}

function emptySummary(selected: number): EmailBatchSummary {
  return {
    selected,
    hunterAttempted: 0,
    found: 0,
    verified: 0,
    mxValid: 0,
    risky: 0,
    invalid: 0,
    notFound: 0,
    retryable: 0,
    pending: 0,
    budgetExhausted: false,
  };
}

async function persistCandidate(
  candidate: EmailBatchCandidate,
  update: EmailBatchUpdate,
): Promise<void> {
  const sql = getSql();
  if (update.email) {
    await sql`
      UPDATE leads
      SET owner_email = ${update.email},
          owner_name = COALESCE(${update.ownerName ?? null}, owner_name),
          owner_position = COALESCE(${update.ownerPosition ?? null}, owner_position),
          email_confidence = ${update.confidence ?? null},
          email_verification_status = ${update.verificationStatus ?? "unverified"},
          email_verification_source = ${update.verificationSource ?? null},
          email_verified_at = ${update.verificationStatus === "verified" ? new Date() : null},
          email_enrichment_status = ${update.state},
          email_enrichment_error = ${update.error ?? null},
          email_enrichment_next_attempt_at = ${update.nextAttemptAt ?? null},
          enriched_at = NOW(),
          updated_at = NOW()
      WHERE id = ${candidate.id} AND workspace_id = ${candidate.workspaceId}
    `;
    return;
  }

  await sql`
    UPDATE leads
    SET email_verification_status = COALESCE(
          ${update.verificationStatus ?? null},
          email_verification_status
        ),
        email_verification_source = COALESCE(
          ${update.verificationSource ?? null},
          email_verification_source
        ),
        email_verified_at = CASE
          WHEN ${update.verificationStatus ?? null} = 'verified' THEN NOW()
          ELSE email_verified_at
        END,
        email_enrichment_status = ${update.state},
        email_enrichment_error = ${update.error ?? null},
        email_enrichment_next_attempt_at = ${update.nextAttemptAt ?? null},
        updated_at = NOW()
    WHERE id = ${candidate.id} AND workspace_id = ${candidate.workspaceId}
  `;
}

async function releaseCandidates(
  candidates: EmailBatchCandidate[],
  reason: string,
  nextAttemptAt: Date | null = null,
): Promise<void> {
  if (!candidates.length) return;
  const sql = getSql();
  const ids = candidates.map((candidate) => candidate.id);
  const workspaceIds = [...new Set(candidates.map((candidate) => candidate.workspaceId))];
  await sql`
    UPDATE leads
    SET email_enrichment_status = 'pending',
        email_enrichment_error = ${reason},
        email_enrichment_next_attempt_at = ${nextAttemptAt},
        updated_at = NOW()
    WHERE id = ANY(${ids}::bigint[])
      AND workspace_id = ANY(${workspaceIds}::uuid[])
      AND email_enrichment_status = 'processing'
  `;
}

const defaultDependencies: EmailBatchDependencies = {
  findEmail,
  verifyMinimum: verifyEmailMinimum,
  mark: persistCandidate,
  release: releaseCandidates,
};

/**
 * Sequential by design: Hunter is the scarce resource and an atomic reservation
 * happens immediately before every request. On provider throttling or budget
 * exhaustion, untouched candidates are released back to pending.
 */
export async function processEmailCandidates(
  candidates: EmailBatchCandidate[],
  dependencies: EmailBatchDependencies = defaultDependencies,
): Promise<EmailBatchSummary> {
  const summary = emptySummary(candidates.length);

  for (let index = 0; index < candidates.length; index++) {
    const candidate = candidates[index];
    const existingEmail = candidate.ownerEmail || candidate.email;

    if (existingEmail) {
      const minimum = await dependencies.verifyMinimum(existingEmail);
      // El resolver falló por algo pasajero: reintentar, no condenar el lead.
      if (minimum.status === "unknown") {
        await dependencies.mark(candidate, {
          state: "retryable",
          error: minimum.reason,
          nextAttemptAt: retryAt(candidate.attempts),
        });
        summary.retryable++;
        continue;
      }
      const status = mailboxVerificationStatus(null, minimum);
      await dependencies.mark(candidate, {
        state: status === "invalid" ? "invalid" : "completed",
        verificationStatus: status,
        verificationSource: "dns_mx",
        error: minimum.reason,
      });
      if (status === "invalid") summary.invalid++;
      else summary.mxValid++;
      continue;
    }

    const domain = domainOf(candidate.website);
    if (!domain) {
      await dependencies.mark(candidate, {
        state: "not_found",
        error: "missing_website_domain",
      });
      summary.notFound++;
      continue;
    }

    try {
      summary.hunterAttempted++;
      // El crédito se carga a la subcuenta dueña del lead, no al pozo global.
      const result = await dependencies.findEmail(domain, candidate.workspaceId);
      if (result.outcome === "budget_exhausted" || result.outcome === "not_configured") {
        const remaining = candidates.slice(index);
        const reason =
          result.outcome === "budget_exhausted"
            ? "hunter_budget_exhausted"
            : "hunter_not_configured";
        await dependencies.release(
          remaining,
          reason,
          result.outcome === "budget_exhausted" ? nextMonth() : undefined,
        );
        summary.pending += remaining.length;
        summary.budgetExhausted = result.outcome === "budget_exhausted";
        break;
      }

      if (result.outcome === "not_found" || !result.email) {
        await dependencies.mark(candidate, {
          state: "not_found",
          error: "hunter_no_result",
        });
        summary.notFound++;
        continue;
      }

      const minimum = await dependencies.verifyMinimum(result.email);
      // Hunter ya cobró el crédito y devolvió un email: guardarlo sin verificar
      // y reintentar la verificación después es mejor que tirarlo o marcarlo
      // inválido por un fallo de DNS nuestro.
      if (minimum.status === "unknown") {
        await dependencies.mark(candidate, {
          state: "retryable",
          email: minimum.email,
          ownerName: result.name,
          ownerPosition: result.position,
          confidence: result.confidence,
          verificationStatus: "unverified",
          verificationSource: null,
          error: minimum.reason,
          nextAttemptAt: retryAt(candidate.attempts),
        });
        summary.found++;
        summary.retryable++;
        continue;
      }
      const verificationStatus = mailboxVerificationStatus(
        result.verificationStatus,
        minimum,
      );
      await dependencies.mark(candidate, {
        state: verificationStatus === "invalid" ? "invalid" : "completed",
        email: minimum.email,
        ownerName: result.name,
        ownerPosition: result.position,
        confidence: result.confidence,
        verificationStatus,
        verificationSource:
          verificationStatus === "verified" ? "hunter+dns_mx" : "dns_mx",
        error: minimum.reason,
      });
      summary.found++;
      if (verificationStatus === "verified") summary.verified++;
      else if (verificationStatus === "mx_valid") summary.mxValid++;
      else if (verificationStatus === "risky") summary.risky++;
      else summary.invalid++;
    } catch (error) {
      const isRetryable = error instanceof HunterRetryableError;
      const nextAttemptAt = retryAt(candidate.attempts);
      await dependencies.mark(candidate, {
        state: "retryable",
        error: error instanceof Error ? error.message : "hunter_error",
        nextAttemptAt,
      });
      summary.retryable++;

      if (isRetryable) {
        const remaining = candidates.slice(index + 1);
        await dependencies.release(remaining, "hunter_temporarily_unavailable", nextAttemptAt);
        summary.pending += remaining.length;
        break;
      }
    }
  }

  return summary;
}

export async function claimEmailCandidates(
  limit: number,
  workspaceId: string,
): Promise<EmailBatchCandidate[]> {
  const safeLimit = Math.max(1, Math.min(500, Math.trunc(limit)));
  const sql = getSql();
  const rows = await sql`
    WITH candidates AS (
      SELECT id
      FROM leads
      WHERE workspace_id = ${workspaceId}
        AND email_enrichment_status IN ('pending', 'retryable')
        AND (email_enrichment_next_attempt_at IS NULL OR email_enrichment_next_attempt_at <= NOW())
        AND email_verification_status <> 'verified'
        AND (
          NULLIF(owner_email, '') IS NOT NULL
          OR NULLIF(email, '') IS NOT NULL
          OR NULLIF(website, '') IS NOT NULL
        )
        AND outreach_status NOT IN ('do_not_contact', 'contacted', 'replied')
      ORDER BY opportunity_score DESC, pain_score DESC, created_at ASC, id ASC
      FOR UPDATE SKIP LOCKED
      LIMIT ${safeLimit}
    )
    UPDATE leads l
    SET email_enrichment_status = 'processing',
        email_enrichment_attempts = email_enrichment_attempts + 1,
        email_enrichment_error = NULL,
        updated_at = NOW()
    FROM candidates
    WHERE l.id = candidates.id
    RETURNING l.id::text AS id, l.name, l.website, l.email,
              l.owner_email, l.email_enrichment_attempts,
              l.workspace_id::text AS workspace_id
  `;
  return (rows as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    name: String(row.name),
    website: row.website ? String(row.website) : null,
    email: row.email ? String(row.email) : null,
    ownerEmail: row.owner_email ? String(row.owner_email) : null,
    attempts: Number(row.email_enrichment_attempts ?? 1),
    workspaceId: String(row.workspace_id),
  }));
}

export async function runEmailEnrichmentBatch(
  limit: number,
  workspaceId: string,
): Promise<EmailBatchSummary> {
  const candidates = await claimEmailCandidates(limit, workspaceId);
  return processEmailCandidates(candidates);
}
