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
  status: "mx_valid" | "invalid";
  reason: string | null;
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
  } catch {
    return {
      email,
      formatValid: true,
      mxValid: false,
      mxHosts: [],
      status: "invalid",
      reason: "mx_lookup_failed",
    };
  }
}

export function mailboxVerificationStatus(
  providerStatus: string | null | undefined,
  minimum: MinimumEmailVerification,
): EmailVerificationStatus {
  if (!minimum.formatValid || !minimum.mxValid) return "invalid";
  const status = providerStatus?.trim().toLowerCase();
  if (status === "valid" || status === "verified" || status === "deliverable") return "verified";
  if (status === "accept_all" || status === "risky" || status === "webmail") return "risky";
  if (status === "invalid" || status === "undeliverable" || status === "blocked") return "invalid";
  return "mx_valid";
}
