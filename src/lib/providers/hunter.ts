import { workspaceHunterCap } from "@/lib/budget/hunter";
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

/**
 * Un corte de red o un timeout es reintentable; un 400 de Hunter no lo es.
 * `AbortSignal`/`AbortController` produce un DOMException `AbortError` y
 * `AbortSignal.timeout` uno `TimeoutError` — ninguno es TypeError, que es lo
 * que rompía la clasificación anterior. Los fallos de red de undici sí llegan
 * como `TypeError: fetch failed`, con la causa real en `cause`.
 */
export function isTransientNetworkError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error.name === "AbortError" || error.name === "TimeoutError") return true;

  const cause = (error as { cause?: unknown }).cause;
  const causeCode = cause && typeof cause === "object" && "code" in cause
    ? String((cause as { code?: unknown }).code ?? "").toUpperCase()
    : "";
  if (
    ["ETIMEDOUT", "ECONNRESET", "ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_SOCKET"].includes(causeCode)
  ) return true;

  const message = error.message.toLowerCase();
  return ["fetch failed", "network error", "timeout", "timed out", "aborted", "socket hang up"]
    .some((needle) => message.includes(needle));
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
 * `workspaceId` es obligatorio (aunque acepte null) para que cada call site
 * declare a qué subcuenta le carga el crédito: con él, el gasto se mide contra
 * la tajada de esa subcuenta; con null, contra la cuota global.
 */
export async function findEmail(
  domain: string,
  workspaceId: string | null,
): Promise<HunterResult> {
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
    workspaceId
      ? { workspaceId, cap: await workspaceHunterCap(workspaceId) }
      : undefined,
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

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);

  try {
    const params = new URLSearchParams({ domain, api_key: key });
    const res = await fetch(`${URL}?${params.toString()}`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    const retryableStatus = res.status === 429 || res.status >= 500;

    if (reservation.reservationId) {
      await finalizeUsageReservation(reservation.reservationId, {
        httpStatus: res.status,
        creditsUsed: retryableStatus ? 0 : 1,
        release: retryableStatus,
      });
    } else {
      await logUsage({
        provider: "hunter",
        endpoint: "domain-search",
        httpStatus: res.status,
        creditsUsed: retryableStatus ? 0 : 1,
        cached: retryableStatus,
        workspaceId,
      });
    }

    if (retryableStatus) {
      throw new HunterRetryableError(
        res.status === 429
          ? "Hunter rate limit reached"
          : "Hunter request failed with HTTP " + res.status,
        res.status,
      );
    }

    const data = await res.json();
    const emails = Array.isArray(data?.data?.emails) ? data.data.emails as HunterEmail[] : [];
    const best = selectHunterContact(emails);
    return {
      outcome: best?.value ? "found" : "not_found",
      email: best?.value ?? null,
      confidence: best?.confidence ?? null,
      name: [best?.first_name, best?.last_name].filter(Boolean).join(" ") || null,
      position: best?.position?.trim() || null,
      verificationStatus: best?.verification?.status?.trim().toLowerCase() || null,
      raw: data?.data ?? null,
    };
  } catch (err) {
    clearTimeout(timeout);

    if (err instanceof HunterRetryableError) throw err;

    // Abortar un fetch lanza un DOMException llamado AbortError, NO un
    // TypeError: la condición anterior (`err instanceof TypeError`) nunca se
    // cumplía para el timeout de 20 s, así que un corte de red se cobraba 1
    // crédito y dejaba el lead marcado "sin email" en vez de reintentable.
    const retryable = isTransientNetworkError(err);

    let status = 0;
    if (err && typeof err === "object" && "status" in err) {
      status = Number((err as { status: unknown }).status) || 0;
    }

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
        workspaceId,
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
  } finally {
    clearTimeout(timeout);
  }
}