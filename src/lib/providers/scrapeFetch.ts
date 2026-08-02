import axios from "axios";
import { isFetchAllowed } from "@/lib/compliance/robots";
import { assertPublicHttpUrl, resolvePublicHttpTarget } from "@/lib/security/public-url";

export interface FetchedPage {
  body: string;
  status: number;
  finalUrl: string;
}

const USER_AGENT = "LeadForgeBot/1.0 (+discovery)";

/**
 * SSRF- and robots.txt-safe GET of a public HTML/XML page, for the no-API
 * scrapers in this directory. Mirrors src/lib/audit/cheerio.ts's fetch (same
 * SSRF pinning, same manual redirect re-validation) but is reused across 4
 * different providers instead of being private to the audit module. Never
 * throws — callers treat `null` as "skip this source", same best-effort
 * contract as the rest of src/lib/providers.
 */
export async function fetchPublicPage(rawUrl: string): Promise<FetchedPage | null> {
  let currentUrl: string;
  try {
    currentUrl = (await assertPublicHttpUrl(rawUrl)).toString();
  } catch {
    return null;
  }
  if (!(await isFetchAllowed(currentUrl))) return null;

  try {
    for (let redirect = 0; redirect <= 5; redirect += 1) {
      const target = await resolvePublicHttpTarget(currentUrl);
      const res = await axios.get<string>(target.url.toString(), {
        timeout: 15_000,
        maxRedirects: 0,
        maxContentLength: 3_000_000,
        maxBodyLength: 3_000_000,
        responseType: "text",
        validateStatus: () => true,
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "text/html,application/xhtml+xml,application/xml,text/xml;q=0.9,*/*;q=0.8",
        },
        httpAgent: target.httpAgent,
        httpsAgent: target.httpsAgent,
      });
      if (res.status >= 300 && res.status < 400 && res.headers.location) {
        currentUrl = (await assertPublicHttpUrl(new URL(res.headers.location, currentUrl).toString())).toString();
        continue;
      }
      if (res.status >= 400 || typeof res.data !== "string") return null;
      return { body: res.data, status: res.status, finalUrl: currentUrl };
    }
    return null;
  } catch {
    return null;
  }
}

/** Politeness delay between requests to the same third-party host. */
export function politeDelay(ms = 350): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Parses a JSON-array env var used to configure a no-API source list
 * (e.g. CHAMBER_DIRECTORY_SOURCES). Missing or malformed config degrades to
 * "no sources" instead of breaking the scrape task — these providers are
 * under active development and are opt-in per deployment.
 */
export function parseJsonArrayEnv<T>(envVar: string): T[] {
  const raw = process.env[envVar];
  if (!raw?.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    console.warn(`[providers] ${envVar} no es un JSON array válido; se ignora`);
    return [];
  }
}
