import { resolveMx } from "node:dns/promises";

export type EmailVerificationStatus =
  | "unverified"
  | "mx_valid"
  | "verified"
  | "risky"
  | "invalid";

export interface MinimumEmailVerification {
  email: string;
  formatValid: boolean;
  mxValid: boolean;
  mxHosts: string[];
  /**
   * `unknown` = el resolver falló por algo pasajero y NO sabemos si el dominio
   * recibe correo. Es distinto de `invalid`: `invalid` es terminal y saca al
   * lead de toda campaña, `unknown` pide reintentar. Antes ambos casos caían en
   * `invalid`, así que un hipo de DNS de 30 s quemaba el lote entero.
   */
  status: "mx_valid" | "invalid" | "unknown";
  reason: string | null;
}

/**
 * Códigos de node:dns que significan "este dominio NO recibe correo".
 * Cualquier otro (EAI_AGAIN, ETIMEOUT, ESERVFAIL, EREFUSED, ECONNREFUSED…) es
 * un problema del resolver, no del dominio.
 */
const PERMANENT_DNS_CODES = new Set(["ENOTFOUND", "ENODATA"]);

function dnsErrorCode(error: unknown): string | null {
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string") return code.toUpperCase();
  }
  return null;
}

export type MxResolver = (domain: string) => Promise<Array<{ exchange: string; priority: number }>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value: string | null | undefined): string {
  return value?.trim().toLowerCase() ?? "";
}

export function isValidEmailFormat(value: string | null | undefined): boolean {
  const email = normalizeEmail(value);
  if (!email || email.length > 320 || !EMAIL_PATTERN.test(email)) return false;
  const [local, domain] = email.split("@");
  return Boolean(local && local.length <= 64 && domain && domain.length <= 255);
}

/**
 * Minimum technical verification: syntactically valid address and a receiving
 * domain with at least one usable MX record. This does not prove that the
 * mailbox exists; campaign exports still require a mailbox-level "verified"
 * status from Hunter or another verifier.
 */
export async function verifyEmailMinimum(
  value: string,
  resolver: MxResolver = resolveMx,
): Promise<MinimumEmailVerification> {
  const email = normalizeEmail(value);
  if (!isValidEmailFormat(email)) {
    return {
      email,
      formatValid: false,
      mxValid: false,
      mxHosts: [],
      status: "invalid",
      reason: "invalid_format",
    };
  }

  const domain = email.slice(email.lastIndexOf("@") + 1);
  try {
    const records = await resolver(domain);
    const hosts = records
      .map((record) => record.exchange.trim().toLowerCase())
      .filter((exchange) => exchange && exchange !== ".");
    if (!hosts.length) {
      return {
        email,
        formatValid: true,
        mxValid: false,
        mxHosts: [],
        status: "invalid",
        reason: "no_mx",
      };
    }
    return {
      email,
      formatValid: true,
      mxValid: true,
      mxHosts: [...new Set(hosts)],
      status: "mx_valid",
      reason: null,
    };
  } catch (error) {
    const code = dnsErrorCode(error);
    const permanent = code != null && PERMANENT_DNS_CODES.has(code);
    return {
      email,
      formatValid: true,
      mxValid: false,
      mxHosts: [],
      status: permanent ? "invalid" : "unknown",
      reason: permanent ? "no_mx" : `mx_lookup_failed:${code ?? "unknown"}`,
    };
  }
}

export function mailboxVerificationStatus(
  providerStatus: string | null | undefined,
  minimum: MinimumEmailVerification,
): EmailVerificationStatus {
  // No sabemos nada del dominio: dejar el lead como estaba, nunca marcarlo
  // inválido por un fallo de infraestructura nuestra.
  if (minimum.status === "unknown") return "unverified";
  if (!minimum.formatValid || !minimum.mxValid) return "invalid";
  const status = providerStatus?.trim().toLowerCase();
  if (status === "valid" || status === "verified" || status === "deliverable") return "verified";
  if (status === "accept_all" || status === "risky" || status === "webmail") return "risky";
  if (status === "invalid" || status === "undeliverable" || status === "blocked") return "invalid";
  return "mx_valid";
}
