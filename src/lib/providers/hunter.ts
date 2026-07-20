import axios from "axios";
import { logUsage, withinMonthlyBudget } from "@/lib/usage/log";

const URL = "https://api.hunter.io/v2/domain-search";

export interface HunterResult {
  email: string | null;
  confidence: number | null;
  name: string | null;
  position: string | null;
  raw: unknown;
}

interface HunterEmail {
  value?: string;
  first_name?: string;
  last_name?: string;
  position?: string;
  confidence?: number;
  verification?: { status?: string };
}

const DECISION_MAKER = /\b(owner|founder|co-founder|ceo|chief executive|president|managing director|general manager|manager|principal)\b/i;

export function selectHunterContact(emails: HunterEmail[]): HunterEmail | undefined {
  const ranked = [...emails].sort((a, b) => {
    const roleA = DECISION_MAKER.test(a.position ?? "") ? 1 : 0;
    const roleB = DECISION_MAKER.test(b.position ?? "") ? 1 : 0;
    const verifiedA = a.verification?.status === "valid" ? 1 : 0;
    const verifiedB = b.verification?.status === "valid" ? 1 : 0;
    return roleB - roleA || verifiedB - verifiedA || (b.confidence ?? 0) - (a.confidence ?? 0);
  });
  return ranked.find((candidate) => Boolean(candidate.value));
}

/**
 * Domain → best contact email. Called ONLY from the enrich job for hot leads
 * (free tier is tiny — guarded by BUDGET_HUNTER_MONTHLY).
 */
export async function findEmail(domain: string): Promise<HunterResult> {
  const key = process.env.HUNTER_API_KEY;
  if (!key) return { email: null, confidence: null, name: null, position: null, raw: null };
  if (!(await withinMonthlyBudget("hunter", "BUDGET_HUNTER_MONTHLY"))) {
    return { email: null, confidence: null, name: null, position: null, raw: { skipped: "budget" } };
  }
  try {
    const res = await axios.get(URL, {
      params: { domain, api_key: key },
      timeout: 20_000,
    });
    await logUsage({ provider: "hunter", endpoint: "domain-search", httpStatus: res.status, creditsUsed: 1 });
    const emails = Array.isArray(res.data?.data?.emails) ? res.data.data.emails as HunterEmail[] : [];
    const best = selectHunterContact(emails);
    return {
      email: best?.value ?? null,
      confidence: best?.confidence ?? null,
      name: [best?.first_name, best?.last_name].filter(Boolean).join(" ") || null,
      position: best?.position?.trim() || null,
      raw: res.data?.data ?? null,
    };
  } catch (err) {
    const status = axios.isAxiosError(err) ? err.response?.status ?? 0 : 0;
    await logUsage({ provider: "hunter", endpoint: "domain-search", httpStatus: status });
    return { email: null, confidence: null, name: null, position: null, raw: null };
  }
}
