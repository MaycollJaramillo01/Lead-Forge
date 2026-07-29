import axios from "axios";
import {
  finalizeUsageReservation,
  logUsage,
  reserveMonthlyBudget,
} from "@/lib/usage/log";

const URL = "https://api.hunter.io/v2/domain-search";

export interface HunterResult {
  outcome: "found" | "not_found" | "budget_exhausted" | "not_configured";
  email: string | null;
  confidence: number | null;
  name: string | null;
  position: string | null;
  verificationStatus: string | null;
  raw: unknown;
}

export interface HunterEmail {
  value?: string;
  first_name?: string;
  last_name?: string;
  position?: string;
  confidence?: number;
  verification?: { status?: string };
}

export class HunterRetryableError extends Error {
  constructor(
    message: string,
    public readonly httpStatus: number,
  ) {
    super(message);
    this.name = "HunterRetryableError";
  }
}

const DECISION_MAKER = /\b(owner|founder|co-founder|ceo|chief executive|president|managing director|general manager|manager|principal)\b/i;
const GENERIC_LOCAL_PART = /^(info|hello|contact|sales|support|office|admin|team|enquiries|inquiries)@/i;

export function selectHunterContact(emails: HunterEmail[]): HunterEmail | undefined {
  const ranked = [...emails].sort((a, b) => {
    const roleA = DECISION_MAKER.test(a.position ?? "") ? 1 : 0;
    const roleB = DECISION_MAKER.test(b.position ?? "") ? 1 : 0;
    const namedA = a.first_name || a.last_name ? 1 : 0;
    const namedB = b.first_name || b.last_name ? 1 : 0;
    const personalA = a.value && !GENERIC_LOCAL_PART.test(a.value) ? 1 : 0;
    const personalB = b.value && !GENERIC_LOCAL_PART.test(b.value) ? 1 : 0;
    const verifiedA = a.verification?.status === "valid" ? 1 : 0;
    const verifiedB = b.verification?.status === "valid" ? 1 : 0;
    return (
      roleB - roleA ||
      namedB - namedA ||
      personalB - personalA ||
      verifiedB - verifiedA ||
      (b.confidence ?? 0) - (a.confidence ?? 0)
    );
  });
  return ranked.find((candidate) => Boolean(candidate.value));
}

/**
 * Domain → best contact email. Called ONLY from the enrich job for hot leads
 * (free tier is tiny — guarded by BUDGET_HUNTER_MONTHLY).
 */
export async function findEmail(domain: string): Promise<HunterResult> {
  const key = process.env.HUNTER_API_KEY;
  if (!key) {
    return {
      outcome: "not_configured",
      email: null,
      confidence: null,
      name: null,
      position: null,
      verificationStatus: null,
      raw: null,
    };
  }
  const reservation = await reserveMonthlyBudget(
    "hunter",
    "domain-search",
    "BUDGET_HUNTER_MONTHLY",
  );
  if (!reservation.allowed) {
    return {
      outcome: "budget_exhausted",
      email: null,
      confidence: null,
      name: null,
      position: null,
      verificationStatus: null,
      raw: { skipped: "budget", cap: reservation.cap, used: reservation.used },
    };
  }
  try {
    const res = await axios.get(URL, {
      params: { domain, api_key: key },
      timeout: 20_000,
    });
    if (reservation.reservationId) {
      await finalizeUsageReservation(reservation.reservationId, {
        httpStatus: res.status,
        creditsUsed: 1,
      });
    } else {
      await logUsage({
        provider: "hunter",
        endpoint: "domain-search",
        httpStatus: res.status,
        creditsUsed: 1,
      });
    }
    const emails = Array.isArray(res.data?.data?.emails) ? res.data.data.emails as HunterEmail[] : [];
    const best = selectHunterContact(emails);
    return {
      outcome: best?.value ? "found" : "not_found",
      email: best?.value ?? null,
      confidence: best?.confidence ?? null,
      name: [best?.first_name, best?.last_name].filter(Boolean).join(" ") || null,
      position: best?.position?.trim() || null,
      verificationStatus: best?.verification?.status?.trim().toLowerCase() || null,
      raw: res.data?.data ?? null,
    };
  } catch (err) {
    const status = axios.isAxiosError(err) ? err.response?.status ?? 0 : 0;
    const retryable =
      status === 429 ||
      status >= 500 ||
      (axios.isAxiosError(err) && ["ECONNABORTED", "ETIMEDOUT", "ECONNRESET"].includes(err.code ?? ""));
    if (reservation.reservationId) {
      await finalizeUsageReservation(reservation.reservationId, {
        httpStatus: status,
        release: retryable,
      });
    } else {
      await logUsage({
        provider: "hunter",
        endpoint: "domain-search",
        httpStatus: status,
        creditsUsed: retryable ? 0 : 1,
        cached: retryable,
      });
    }
    if (retryable) {
      throw new HunterRetryableError(
        status === 429
          ? "Hunter rate limit reached"
          : "Hunter request timed out or is temporarily unavailable",
        status,
      );
    }
    return {
      outcome: "not_found",
      email: null,
      confidence: null,
      name: null,
      position: null,
      verificationStatus: null,
      raw: null,
    };
  }
}
