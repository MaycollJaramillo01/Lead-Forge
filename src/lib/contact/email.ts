import { isIP } from "node:net";
import { lookup } from "node:dns/promises";
import * as cheerio from "cheerio";
import { isFetchAllowed } from "@/lib/compliance/robots";

const MAX_HTML_BYTES = 2_000_000;
const MAX_PAGES = 4;
const CONTACT_HINT = /(?:contact|contacto|about|nosotros|acerca|support|soporte)/i;
const EMAIL_PATTERN = /[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+/gi;
const GENERIC_PREFIXES = [
  "contact",
  "contacto",
  "hello",
  "hola",
  "info",
  "office",
  "sales",
  "support",
  "ventas",
];

export interface PublicEmailCandidate {
  email: string;
  sourceUrl: string;
}

export interface PublicEmailDiscovery {
  email: string | null;
  sourceUrl: string | null;
  candidates: PublicEmailCandidate[];
  pagesScanned: string[];
}

function normalizeEmail(value: string): string | null {
  const email = value
    .trim()
    .replace(/^mailto:/i, "")
    .split("?")[0]
    .toLowerCase();
  if (!EMAIL_PATTERN.test(email)) {
    EMAIL_PATTERN.lastIndex = 0;
    return null;
  }
  EMAIL_PATTERN.lastIndex = 0;

  const [local, domain] = email.split("@");
  if (!local || !domain) return null;
  if (/^(?:example\.(?:com|org|net)|domain\.com|email\.com|test\.)/.test(domain)) return null;
  if (/^(?:no-?reply|donotreply|yourname|name|email)$/.test(local)) return null;
  if (/\.(?:avif|gif|jpe?g|png|svg|webp)$/.test(email)) return null;
  return email;
}

/** Extracts only emails explicitly present in public HTML or mailto links. */
export function extractPublicEmails(html: string): string[] {
  const $ = cheerio.load(html);
  const found = new Set<string>();

  $('a[href^="mailto:"]').each((_index, element) => {
    const email = normalizeEmail($(element).attr("href") ?? "");
    if (email) found.add(email);
  });

  for (const match of html.matchAll(new RegExp(EMAIL_PATTERN.source, "gi"))) {
    const email = normalizeEmail(match[0]);
    if (email) found.add(email);
  }

  return [...found];
}

function isPrivateAddress(address: string): boolean {
  if (address === "::1" || address === "0:0:0:0:0:0:0:1") return true;
  if (/^(?:fc|fd|fe80):/i.test(address)) return true;
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some(Number.isNaN)) return false;
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
}

async function assertPublicUrl(url: URL): Promise<void> {
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error("unsupported protocol");
  const hostname = url.hostname.toLowerCase();
  if (hostname === "localhost" || hostname.endsWith(".local")) throw new Error("private host");

  if (isIP(hostname)) {
    if (isPrivateAddress(hostname)) throw new Error("private address");
    return;
  }

  const addresses = await lookup(hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(({ address }) => isPrivateAddress(address))) {
    throw new Error("private address");
  }
}

interface FetchedPage {
  url: string;
  html: string;
}

async function fetchPublicHtml(input: URL): Promise<FetchedPage | null> {
  let current = new URL(input);
  for (let redirect = 0; redirect <= 3; redirect += 1) {
    await assertPublicUrl(current);
    if (!(await isFetchAllowed(current.toString()))) return null;

    const response = await fetch(current, {
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
      headers: { "User-Agent": "LeadForgeBot/1.0 (+public-contact-discovery)" },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return null;
      current = new URL(location, current);
      continue;
    }
    if (!response.ok) return null;

    const contentType = response.headers.get("content-type") ?? "";
    if (contentType && !/text\/html|application\/xhtml\+xml/i.test(contentType)) return null;
    const declaredLength = Number(response.headers.get("content-length") ?? "0");
    if (declaredLength > MAX_HTML_BYTES) return null;
    const html = await response.text();
    if (html.length > MAX_HTML_BYTES) return null;
    return { url: current.toString(), html };
  }
  return null;
}

function contactPageUrls(page: FetchedPage): URL[] {
  const $ = cheerio.load(page.html);
  const base = new URL(page.url);
  const urls = new Map<string, URL>();
  $("a[href]").each((_index, element) => {
    const href = $(element).attr("href") ?? "";
    const text = $(element).text();
    if (!CONTACT_HINT.test(`${href} ${text}`)) return;
    try {
      const url = new URL(href, base);
      url.hash = "";
      if (url.origin === base.origin && !urls.has(url.toString())) urls.set(url.toString(), url);
    } catch {
      // Ignore malformed public links.
    }
  });
  return [...urls.values()].slice(0, MAX_PAGES - 1);
}

function candidateScore(candidate: PublicEmailCandidate, websiteHost: string): number {
  const [local, domain] = candidate.email.split("@");
  let score = 0;
  if (domain === websiteHost || websiteHost.endsWith(`.${domain}`)) score += 20;
  if (GENERIC_PREFIXES.includes(local)) score += 10;
  if (CONTACT_HINT.test(candidate.sourceUrl)) score += 5;
  return score;
}

/**
 * Crawls the homepage plus a maximum of three explicitly linked contact pages.
 * It respects robots.txt and returns public evidence for every candidate.
 */
export async function discoverPublicEmail(website: string): Promise<PublicEmailDiscovery> {
  let homepageUrl: URL;
  try {
    homepageUrl = new URL(website);
  } catch {
    return { email: null, sourceUrl: null, candidates: [], pagesScanned: [] };
  }

  const homepage = await fetchPublicHtml(homepageUrl).catch(() => null);
  if (!homepage) return { email: null, sourceUrl: null, candidates: [], pagesScanned: [] };

  const pages: FetchedPage[] = [homepage];
  for (const url of contactPageUrls(homepage)) {
    const page = await fetchPublicHtml(url).catch(() => null);
    if (page) pages.push(page);
  }

  const unique = new Map<string, PublicEmailCandidate>();
  for (const page of pages) {
    for (const email of extractPublicEmails(page.html)) {
      if (!unique.has(email)) unique.set(email, { email, sourceUrl: page.url });
    }
  }

  const host = homepageUrl.hostname.replace(/^www\./, "").toLowerCase();
  const candidates = [...unique.values()].sort(
    (a, b) => candidateScore(b, host) - candidateScore(a, host) || a.email.localeCompare(b.email),
  );
  return {
    email: candidates[0]?.email ?? null,
    sourceUrl: candidates[0]?.sourceUrl ?? null,
    candidates,
    pagesScanned: pages.map(({ url }) => url),
  };
}
