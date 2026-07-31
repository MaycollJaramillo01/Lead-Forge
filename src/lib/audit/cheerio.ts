import axios from "axios";
import * as cheerio from "cheerio";
import { isFetchAllowed } from "@/lib/compliance/robots";
import { assertPublicHttpUrl, resolvePublicHttpTarget } from "@/lib/security/public-url";

export interface SocialProfiles {
  facebook?: string;
  instagram?: string;
  linkedin?: string;
}

export interface CheerioAudit {
  reachable: boolean;
  httpStatus: number | null;
  hasHttps: boolean;
  hasViewportMeta: boolean;
  hasContactForm: boolean;
  cms: string | null; // Wix | Squarespace | Weebly | GoDaddy | WordPress | ...
  cheapBuilder: boolean;
  publicPhone: string | null;
  technologies: string[];
  socialProfiles: SocialProfiles;
  robotsBlocked: boolean;
}

const CHEAP_BUILDERS = ["Wix", "Weebly", "GoDaddy", "Squarespace"];

/** Pure: detect tech + mobile/contact signals from raw HTML. Unit-tested. */
export function analyzeHtml(html: string, finalUrl: string): Omit<CheerioAudit, "reachable" | "httpStatus" | "robotsBlocked"> {
  const $ = cheerio.load(html);
  const hasViewportMeta = $('meta[name="viewport"]').length > 0;
  const hasContactForm =
    $("form").length > 0 ||
    $('input[type="email"]').length > 0 ||
    /contact/i.test($('a[href*="contact"]').text());

  const telHref = $('a[href^="tel:"]').first().attr("href");
  const structuredPhone = $('[itemprop="telephone"]').first().attr("content")
    ?? $('[itemprop="telephone"]').first().text();
  const metaPhone = $('meta[property="business:contact_data:phone_number"]').attr("content");
  const rawPhone = telHref?.slice(4).split("?")[0] ?? structuredPhone ?? metaPhone ?? "";
  let publicPhone: string | null = null;
  if (rawPhone.trim()) {
    try {
      publicPhone = decodeURIComponent(rawPhone).trim().slice(0, 64) || null;
    } catch {
      publicPhone = rawPhone.trim().slice(0, 64) || null;
    }
  }

  const generator = ($('meta[name="generator"]').attr("content") ?? "").trim();
  const lowerHtml = html.toLowerCase();
  let cms: string | null = null;
  if (/wix\.com|_wix|wixstatic/.test(lowerHtml) || /wix/i.test(generator)) cms = "Wix";
  else if (/squarespace/.test(lowerHtml) || /squarespace/i.test(generator)) cms = "Squarespace";
  else if (/weebly/.test(lowerHtml) || /weebly/i.test(generator)) cms = "Weebly";
  else if (/godaddy|websitebuilder/.test(lowerHtml)) cms = "GoDaddy";
  else if (/wp-content|wordpress/.test(lowerHtml) || /wordpress/i.test(generator)) cms = "WordPress";
  else if (/shopify/.test(lowerHtml)) cms = "Shopify";

  const technologies = new Set<string>();
  if (cms) technologies.add(cms);
  if (/_next\/static|__next_data__/.test(lowerHtml)) technologies.add("Next.js");
  if (/react(?:\.production\.min)?\.js|data-reactroot/.test(lowerHtml)) technologies.add("React");
  if (/vue(?:\.runtime)?(?:\.global)?(?:\.prod)?\.js|data-v-/.test(lowerHtml)) technologies.add("Vue.js");
  if (/angular(?:\.min)?\.js|ng-version=/.test(lowerHtml)) technologies.add("Angular");
  if (/bootstrap(?:\.min)?\.(?:css|js)/.test(lowerHtml)) technologies.add("Bootstrap");
  if (/jquery(?:\.min)?\.js/.test(lowerHtml)) technologies.add("jQuery");

  const socialProfiles: SocialProfiles = {};
  $("a[href]").each((_, element) => {
    const href = $(element).attr("href");
    if (!href) return;
    try {
      const candidate = new URL(href, finalUrl);
      const host = candidate.hostname.replace(/^www\./, "").toLowerCase();
      const value = candidate.toString();
      if (!socialProfiles.facebook && /(^|\.)facebook\.com$/.test(host) && !candidate.pathname.startsWith("/sharer")) socialProfiles.facebook = value;
      if (!socialProfiles.instagram && /(^|\.)instagram\.com$/.test(host)) socialProfiles.instagram = value;
      if (!socialProfiles.linkedin && /(^|\.)linkedin\.com$/.test(host) && candidate.pathname.startsWith("/company")) socialProfiles.linkedin = value;
    } catch {
      // Ignore malformed links in third-party HTML.
    }
  });

  return {
    hasHttps: finalUrl.startsWith("https://"),
    hasViewportMeta,
    hasContactForm,
    cms,
    cheapBuilder: cms != null && CHEAP_BUILDERS.includes(cms),
    publicPhone,
    technologies: [...technologies],
    socialProfiles,
  };
}

const EMPTY: CheerioAudit = {
  reachable: false,
  httpStatus: null,
  hasHttps: false,
  hasViewportMeta: false,
  hasContactForm: false,
  cms: null,
  cheapBuilder: false,
  publicPhone: null,
  technologies: [],
  socialProfiles: {},
  robotsBlocked: false,
};

async function fetchPublicHomepage(initialUrl: string) {
  let currentUrl = (await assertPublicHttpUrl(initialUrl)).toString();
  for (let redirect = 0; redirect <= 5; redirect += 1) {
    const target = await resolvePublicHttpTarget(currentUrl);
    const res = await axios.get<string>(target.url.toString(), {
      timeout: 15_000,
      maxRedirects: 0,
      maxContentLength: 2_000_000,
      maxBodyLength: 2_000_000,
      responseType: "text",
      validateStatus: () => true,
      headers: { "User-Agent": "LeadForgeBot/1.0 (+audit)" },
      httpAgent: target.httpAgent,
      httpsAgent: target.httpsAgent,
    });
    if (res.status >= 300 && res.status < 400 && res.headers.location) {
      currentUrl = (await assertPublicHttpUrl(new URL(res.headers.location, currentUrl).toString())).toString();
      continue;
    }
    return { res, finalUrl: currentUrl };
  }
  throw new Error("Website redirected too many times");
}

/** Fetch + analyze a homepage (respecting robots.txt). Never throws. */
export async function auditWithCheerio(url: string): Promise<CheerioAudit> {
  let safeUrl: string;
  try {
    safeUrl = (await assertPublicHttpUrl(url)).toString();
  } catch {
    return EMPTY;
  }
  if (!(await isFetchAllowed(safeUrl))) {
    return { ...EMPTY, robotsBlocked: true };
  }
  try {
    const { res, finalUrl } = await fetchPublicHomepage(safeUrl);
    if (res.status >= 400 || typeof res.data !== "string") {
      return { ...EMPTY, reachable: res.status < 400, httpStatus: res.status, hasHttps: finalUrl.startsWith("https://") };
    }
    const analyzed = analyzeHtml(res.data, finalUrl);
    const poweredBy = String(res.headers["x-powered-by"] ?? "").trim();
    if (poweredBy && !analyzed.technologies.some((tech) => tech.toLowerCase() === poweredBy.toLowerCase())) {
      analyzed.technologies.push(poweredBy.slice(0, 80));
    }
    return { reachable: true, httpStatus: res.status, robotsBlocked: false, ...analyzed };
  } catch {
    return EMPTY;
  }
}
