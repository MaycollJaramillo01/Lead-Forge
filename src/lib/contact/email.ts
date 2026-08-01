import * as cheerio from "cheerio";
import axios from "axios";
import { isFetchAllowed } from "@/lib/compliance/robots";
import { resolvePublicHttpTarget } from "@/lib/security/public-url";

const MAX_HTML_BYTES = 2_000_000;
const MAX_PAGES = 4;
const MAX_DEEP_PAGES = 7;
const MAX_THOROUGH_PAGES = 12;
const CONTACT_HINT = /(?:contact|contacto|about|nosotros|acerca|support|soporte)/i;
const DEEP_CONTACT_HINT = /(?:contact|contacto|about|nosotros|acerca|support|soporte|team|staff|leadership|privacy|policy|legal|empresa|quienes|equipo)/i;
const COMMON_CONTACT_PATHS = [
  "/contact",
  "/contact-us",
  "/contacto",
  "/get-a-quote",
  "/request-a-quote",
  "/free-estimate",
  "/estimate",
  "/about",
  "/about-us",
  "/nosotros",
  "/team",
  "/our-team",
  "/staff",
  "/privacy-policy",
] as const;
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

export interface PublicEmailDiscoveryOptions {
  deep?: boolean;
  thorough?: boolean;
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

function decodeCloudflareEmail(value: string): string | null {
  if (!/^[a-f0-9]+$/i.test(value) || value.length < 4 || value.length % 2 !== 0) return null;
  const key = Number.parseInt(value.slice(0, 2), 16);
  let decoded = "";
  for (let index = 2; index < value.length; index += 2) {
    decoded += String.fromCharCode(Number.parseInt(value.slice(index, index + 2), 16) ^ key);
  }
  return normalizeEmail(decoded);
}

/** Extracts only emails explicitly present in public HTML or mailto links. */
export function extractPublicEmails(html: string): string[] {
  const $ = cheerio.load(html);
  const found = new Set<string>();

  $('a[href^="mailto:"]').each((_index, element) => {
    const email = normalizeEmail($(element).attr("href") ?? "");
    if (email) found.add(email);
  });

  $("[data-cfemail]").each((_index, element) => {
    const email = decodeCloudflareEmail($(element).attr("data-cfemail") ?? "");
    if (email) found.add(email);
  });

  $('a[href*="/cdn-cgi/l/email-protection#"]').each((_index, element) => {
    const encoded = ($(element).attr("href") ?? "").split("#").pop() ?? "";
    const email = decodeCloudflareEmail(encoded);
    if (email) found.add(email);
  });

  for (const match of html.matchAll(new RegExp(EMAIL_PATTERN.source, "gi"))) {
    const email = normalizeEmail(match[0]);
    if (email) found.add(email);
  }

  const visibleText = $.root().text();
  const obfuscated = /([a-z0-9.!#$%&'*+/=?^_`{|}~-]+)\s*(?:\[|\()?\s*(?:at|arroba)\s*(?:\]|\))?\s*([a-z0-9-]+(?:\.[a-z0-9-]+)*)\s*(?:\[|\()?\s*(?:dot|punto)\s*(?:\]|\))?\s*([a-z]{2,})/gi;
  for (const match of visibleText.matchAll(obfuscated)) {
    const email = normalizeEmail(`${match[1]}@${match[2]}.${match[3]}`);
    if (email) found.add(email);
  }

  return [...found];
}

interface FetchedPage {
  url: string;
  html: string;
}

async function fetchPublicHtml(input: URL): Promise<FetchedPage | null> {
  let current = new URL(input);
  for (let redirect = 0; redirect <= 3; redirect += 1) {
    const target = await resolvePublicHttpTarget(current.toString());
    if (!(await isFetchAllowed(current.toString()))) return null;

    const response = await axios.get<string>(target.url.toString(), {
      timeout: 15_000,
      maxRedirects: 0,
      maxContentLength: MAX_HTML_BYTES,
      maxBodyLength: MAX_HTML_BYTES,
      responseType: "text",
      validateStatus: () => true,
      headers: { "User-Agent": "LeadForgeBot/1.0 (+public-contact-discovery)" },
      httpAgent: target.httpAgent,
      httpsAgent: target.httpsAgent,
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.location;
      if (!location) return null;
      current = new URL(location, current);
      continue;
    }
    if (response.status < 200 || response.status >= 300) return null;

    const contentType = String(response.headers["content-type"] ?? "");
    if (contentType && !/text\/html|application\/xhtml\+xml/i.test(contentType)) return null;
    const declaredLength = Number(response.headers["content-length"] ?? "0");
    if (declaredLength > MAX_HTML_BYTES) return null;
    const html = response.data;
    if (html.length > MAX_HTML_BYTES) return null;
    return { url: current.toString(), html };
  }
  return null;
}

function contactPageUrls(page: FetchedPage, deep: boolean, thorough: boolean): URL[] {
  const $ = cheerio.load(page.html);
  const base = new URL(page.url);
  const urls = new Map<string, URL>();
  if (thorough) {
    for (const path of COMMON_CONTACT_PATHS) {
      const url = new URL(path, base);
      urls.set(url.toString(), url);
    }
  }
  $("a[href]").each((_index, element) => {
    const href = $(element).attr("href") ?? "";
    const text = $(element).text();
    const hint = deep ? DEEP_CONTACT_HINT : CONTACT_HINT;
    if (!hint.test(`${href} ${text}`)) return;
    try {
      const url = new URL(href, base);
      url.hash = "";
      if (url.origin === base.origin && !urls.has(url.toString())) urls.set(url.toString(), url);
    } catch {
      // Ignore malformed public links.
    }
  });
  if (deep && !thorough) {
    for (const path of COMMON_CONTACT_PATHS) {
      const url = new URL(path, base);
      if (!urls.has(url.toString())) urls.set(url.toString(), url);
    }
  }
  const maxPages = thorough ? MAX_THOROUGH_PAGES : deep ? MAX_DEEP_PAGES : MAX_PAGES;
  return [...urls.values()].slice(0, maxPages - 1);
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
export async function discoverPublicEmail(
  website: string,
  options: PublicEmailDiscoveryOptions = {},
): Promise<PublicEmailDiscovery> {
  let homepageUrl: URL;
  try {
    homepageUrl = new URL(website);
  } catch {
    return { email: null, sourceUrl: null, candidates: [], pagesScanned: [] };
  }

  const homepage = await fetchPublicHtml(homepageUrl).catch(() => null);
  if (!homepage) return { email: null, sourceUrl: null, candidates: [], pagesScanned: [] };

  const pages: FetchedPage[] = [homepage];
  for (const url of contactPageUrls(
    homepage,
    options.deep === true || options.thorough === true,
    options.thorough === true,
  )) {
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
