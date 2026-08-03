import { discoverPublicEmail, type PublicEmailCandidate } from "@/lib/contact/email";
import { verifyEmailMinimum } from "@/lib/contact/email-verification";
import { getSql } from "@/lib/db";
import { LATINO_CONSTRUCTION_MARKETS } from "@/lib/markets/latinoConstruction";

interface Candidate {
  id: string;
  website: string;
}

type Outcome = "valid" | "invalid" | "notFound" | "duplicate" | "retryable";

const FREE_MAIL_DOMAINS = new Set([
  "aol.com",
  "gmail.com",
  "hotmail.com",
  "icloud.com",
  "outlook.com",
  "proton.me",
  "protonmail.com",
  "yahoo.com",
]);

const EXPANDED_LATINO_STATES = [
  "AZ",
  "CA",
  "CO",
  "FL",
  "GA",
  "IA",
  "ID",
  "IL",
  "KS",
  "LA",
  "MA",
  "MD",
  "MO",
  "NC",
  "NE",
  "NJ",
  "NM",
  "NV",
  "NY",
  "OK",
  "OR",
  "PA",
  "UT",
  "VA",
  "WA",
  "AR",
  "TX",
] as const;

function numberArg(name: string, fallback: number, maximum: number): number {
  const prefix = `--${name}=`;
  const raw = process.argv.find((value) => value.startsWith(prefix))?.slice(prefix.length);
  const value = Number(raw ?? fallback);
  return Number.isFinite(value) ? Math.max(1, Math.min(maximum, Math.trunc(value))) : fallback;
}

function emailDomain(email: string): string {
  return email.slice(email.lastIndexOf("@") + 1).toLowerCase();
}

function websiteHost(website: string): string | null {
  try {
    const normalized = /^https?:\/\//i.test(website) ? website : `https://${website}`;
    return new URL(normalized).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return null;
  }
}

async function withRetry<T>(operation: () => Promise<T>, attempts = 4): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt < attempts) {
        await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** (attempt - 1)));
      }
    }
  }
  throw lastError;
}

export function selectBusinessEmail(
  candidates: PublicEmailCandidate[],
  website: string,
): PublicEmailCandidate | null {
  const host = websiteHost(website);
  if (!host) return null;
  return candidates.find((candidate) => {
    const domain = emailDomain(candidate.email);
    return domain === host || host.endsWith(`.${domain}`) || FREE_MAIL_DOMAINS.has(domain);
  }) ?? null;
}

async function claim(
  limit: number,
  expandedLatinoStates: boolean,
  retryNoEmailDeep: boolean,
  retryDeepThorough: boolean,
  countryOverride: string | null,
): Promise<Candidate[]> {
  const sql = getSql();
  const marketKeys = LATINO_CONSTRUCTION_MARKETS.map(({ city, state }) => `${city}|${state}`);
  // --country=CA|GB: enriquecer fuera de EE. UU. Recolectar un email que el
  // negocio publicó en su propio sitio es lícito en los tres regímenes; la
  // barrera legal (CASL/PECR) se aplica al EXPORTAR a campaña, no acá — y el
  // export exige email_source_url, que es justo lo que este script produce.
  const useOverride = countryOverride != null;
  const rows = await withRetry(() => sql`
    WITH candidates AS (
      SELECT id
      FROM leads
      WHERE is_active IS DISTINCT FROM FALSE
        AND LOWER(COALESCE(source, '')) <> 'yelp'
        AND COALESCE(country, 'US') = ${countryOverride ?? "US"}
        AND (
          ${useOverride}
          OR (${expandedLatinoStates} AND region = ANY(${EXPANDED_LATINO_STATES}::text[]))
          OR (
            NOT ${expandedLatinoStates}
            AND NOT ${useOverride}
            AND CONCAT_WS('|', city, region) = ANY(${marketKeys}::text[])
          )
        )
        AND NULLIF(website, '') IS NOT NULL
        AND NULLIF(COALESCE(owner_email, email), '') IS NULL
        AND email_verification_status <> 'invalid'
        AND email_enrichment_status <> 'processing'
        AND (
          email_enrichment_next_attempt_at IS NULL
          OR email_enrichment_next_attempt_at <= NOW()
        )
        AND (
          (
            ${retryDeepThorough}
            AND COALESCE(email_enrichment_error, '') IN (
              'public_website_no_email_deep',
              'public_website_unrelated_email_deep'
            )
          )
          OR (
            NOT ${retryDeepThorough}
            AND ${retryNoEmailDeep}
            AND COALESCE(email_enrichment_error, '') IN (
              'public_website_no_email',
              'public_website_unrelated_email'
            )
          )
          OR (
            NOT ${retryDeepThorough}
            AND NOT ${retryNoEmailDeep}
            AND COALESCE(email_enrichment_error, '') NOT IN (
              'public_website_no_email',
              'public_website_unrelated_email',
              'public_website_no_email_deep',
              'public_website_unrelated_email_deep',
              'public_website_no_email_thorough',
              'public_website_unrelated_email_thorough',
              'duplicate_email',
              'invalid_format',
              'mx_lookup_failed',
              'no_mx'
            )
          )
        )
      ORDER BY
        (category LIKE '% · %') DESC,
        opportunity_score DESC,
        pain_score DESC,
        created_at ASC,
        id ASC
      FOR UPDATE SKIP LOCKED
      LIMIT ${limit}
    )
    UPDATE leads l
    SET email_enrichment_status = 'processing',
        email_enrichment_attempts = email_enrichment_attempts + 1,
        email_enrichment_error = NULL,
        updated_at = NOW()
    FROM candidates
    WHERE l.id = candidates.id
    RETURNING l.id::text AS id, l.website
  `);
  return (rows as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    website: String(row.website),
  }));
}

async function mark(candidate: Candidate, outcome: Outcome, details?: {
  email?: string;
  sourceUrl?: string;
  reason?: string | null;
}): Promise<void> {
  const sql = getSql();
  if (outcome === "valid" && details?.email) {
    await withRetry(() => sql`
      UPDATE leads
      SET email = ${details.email},
          email_source_url = ${details.sourceUrl ?? null},
          email_verification_status = 'mx_valid',
          email_verification_source = 'public_website+dns_mx',
          email_enrichment_status = 'completed',
          email_enrichment_error = NULL,
          email_enrichment_next_attempt_at = NULL,
          updated_at = NOW()
      WHERE id = ${candidate.id}
    `);
    return;
  }

  const state = outcome === "invalid"
    ? "invalid"
    : outcome === "retryable"
      ? "retryable"
      : "not_found";
  await withRetry(() => sql`
    UPDATE leads
    SET email_enrichment_status = ${state},
        email_enrichment_error = ${details?.reason ?? outcome},
        email_enrichment_next_attempt_at = ${outcome === "retryable"
          ? new Date(Date.now() + 60 * 60 * 1000)
          : null},
        email_verification_status = CASE
          WHEN ${outcome} = 'invalid' THEN 'invalid'
          ELSE email_verification_status
        END,
        updated_at = NOW()
    WHERE id = ${candidate.id}
  `);
}

async function processCandidate(
  candidate: Candidate,
  retryNoEmailDeep: boolean,
  retryDeepThorough: boolean,
): Promise<Outcome> {
  try {
    const discovery = await discoverPublicEmail(candidate.website, {
      deep: retryNoEmailDeep,
      thorough: retryDeepThorough,
    });
    const depthSuffix = retryDeepThorough ? "_thorough" : retryNoEmailDeep ? "_deep" : "";
    if (!discovery.candidates.length) {
      await mark(candidate, "notFound", {
        reason: `public_website_no_email${depthSuffix}`,
      });
      return "notFound";
    }

    const selected = selectBusinessEmail(discovery.candidates, candidate.website);
    if (!selected) {
      await mark(candidate, "notFound", {
        reason: `public_website_unrelated_email${depthSuffix}`,
      });
      return "notFound";
    }

    const verification = await verifyEmailMinimum(selected.email);
    if (verification.status === "invalid") {
      await mark(candidate, "invalid", { reason: verification.reason });
      return "invalid";
    }

    const sql = getSql();
    const duplicateRows = await withRetry(() => sql`
      SELECT id
      FROM leads
      WHERE id <> ${candidate.id}
        AND LOWER(COALESCE(owner_email, email, '')) = ${verification.email}
      LIMIT 1
    `);
    if ((duplicateRows as Array<Record<string, unknown>>).length) {
      await mark(candidate, "duplicate", { reason: "duplicate_email" });
      return "duplicate";
    }

    await mark(candidate, "valid", {
      email: verification.email,
      sourceUrl: selected.sourceUrl,
    });
    return "valid";
  } catch (error) {
    try {
      await mark(candidate, "retryable", {
        reason: (error instanceof Error ? error.message : "public_website_error").slice(0, 500),
      });
    } catch (markError) {
      console.error("Could not release candidate after retries", {
        candidateId: candidate.id,
        error: markError instanceof Error ? markError.message : "database_error",
      });
    }
    return "retryable";
  }
}

async function main() {
  const limit = numberArg("limit", 100, 1_000);
  const concurrency = numberArg("concurrency", 4, 10);
  const repeat = numberArg("repeat", 1, 20);
  const expandedLatinoStates = process.argv.includes("--expanded-latino-states");
  const countryArg = process.argv.find((value) => value.startsWith("--country="))?.slice("--country=".length).toUpperCase() ?? null;
  const countryOverride = countryArg && ["CA", "GB"].includes(countryArg) ? countryArg : null;
  if (countryArg && !countryOverride) throw new Error(`--country solo admite CA o GB (recibido: ${countryArg})`);
  const retryNoEmailDeep = process.argv.includes("--retry-no-email-deep");
  const retryDeepThorough = process.argv.includes("--retry-deep-thorough");
  const total = {
    selected: 0,
    valid: 0,
    invalid: 0,
    notFound: 0,
    duplicate: 0,
    retryable: 0,
  };

  for (let lot = 1; lot <= repeat; lot++) {
    const candidates = await claim(
      limit,
      expandedLatinoStates,
      retryNoEmailDeep,
      retryDeepThorough,
      countryOverride,
    );
    const summary = {
      selected: candidates.length,
      valid: 0,
      invalid: 0,
      notFound: 0,
      duplicate: 0,
      retryable: 0,
    };
    total.selected += candidates.length;

    for (let offset = 0; offset < candidates.length; offset += concurrency) {
      const batch = candidates.slice(offset, offset + concurrency);
      const outcomes = await Promise.all(
        batch.map((candidate) => processCandidate(
          candidate,
          retryNoEmailDeep,
          retryDeepThorough,
        )),
      );
      for (const outcome of outcomes) {
        summary[outcome]++;
        total[outcome]++;
      }
      console.log(JSON.stringify({
        lot,
        processed: Math.min(offset + batch.length, candidates.length),
        ...summary,
      }));
    }

    console.log(JSON.stringify({ lotComplete: true, lot, ...summary }));
    if (candidates.length < limit) break;
  }

  console.log(JSON.stringify({ complete: true, ...total }, null, 2));
}

if (process.env.NODE_ENV !== "test") {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
