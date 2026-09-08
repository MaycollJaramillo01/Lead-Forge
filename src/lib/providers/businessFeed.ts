import * as cheerio from "cheerio";
import { industryMatchesText } from "@/lib/industry/map";
import { logUsage, requestHash } from "@/lib/usage/log";
import { fetchPublicPage, parseJsonArrayEnv, politeDelay } from "./scrapeFetch";
import { extractHCardBusinesses, extractJsonLdBusinesses } from "./structuredData";
import type { DiscoveryParams, DiscoveryProvider, NormalizedLead } from "./types";

export interface BusinessFeedSource {
  url: string;
  /** Tags every lead from this feed; omit to use the task's own city/state. */
  city?: string;
  state?: string;
}

export interface FeedItem {
  title: string;
  link: string;
  description: string;
  pubDate: string;
}

const NAME_PREFIXES = [
  /^new member:?\s*/i,
  /^ribbon cutting:?\s*/i,
  /^welcome (?:our )?(?:new(?:est)? )?members?:?\s*/i,
  /^new business(?:es)?:?\s*/i,
  /^business spotlight:?\s*/i,
  /^member spotlight:?\s*/i,
];

/** Pure: RSS 2.0 <item> and Atom <entry> -> FeedItem[]. Unit-tested. */
export function parseFeedItems(xml: string): FeedItem[] {
  const $ = cheerio.load(xml, { xmlMode: true });
  const out: FeedItem[] = [];
  $("item, entry").each((_, el) => {
    const node = $(el);
    const title = node.children("title").first().text().trim();
    if (!title) return;
    const rssLink = node.children("link").first().text().trim();
    const atomLink =
      node.children('link[rel="alternate"]').first().attr("href") ?? node.children("link").first().attr("href");
    out.push({
      title,
      link: rssLink || atomLink || "",
      description: node.children("description, summary, content").first().text().trim(),
      pubDate: node.children("pubDate, published, updated").first().text().trim(),
    });
  });
  return out;
}

/** Pure: strip a "New Member:" / "Ribbon Cutting:" style prefix to recover the business name. */
export function extractBusinessName(title: string): string {
  let name = title.trim();
  for (const prefix of NAME_PREFIXES) name = name.replace(prefix, "");
  return name.trim();
}

const MAX_ITEMS_PER_FEED = 20;

/**
 * Monitors chamber-of-commerce "new member" / local-journal "new business"
 * RSS/Atom feeds. Distinct mechanism from the other 3 providers: it's a
 * feed-polling source meant for a daily cron rather than an on-demand page
 * scrape, and it catches businesses at the moment they're newest — before
 * they've accumulated reviews or a stale directory listing, and reliably
 * independent (a brand-new local business is never a national chain).
 *
 * Under development: ships with zero feeds (BUSINESS_FEED_SOURCES unset ->
 * no-op). See docs/no-api-scraping.md for the config format.
 */
export const businessFeedProvider: DiscoveryProvider = {
  name: "business_feed",
  async discover(p: DiscoveryParams): Promise<NormalizedLead[]> {
    // Feed items rarely carry coordinates. Only a feed explicitly scoped to
    // the requested city/state is admissible; ZIP/coordinate-only tasks cannot
    // prove that a feed item is inside their boundary.
    const feeds = parseJsonArrayEnv<BusinessFeedSource>("BUSINESS_FEED_SOURCES").filter((feed) =>
      Boolean(
        feed.url &&
        p.city &&
        feed.city &&
        feed.city.toLowerCase() === p.city.toLowerCase() &&
        (!p.state || Boolean(feed.state && feed.state.toLowerCase() === p.state.toLowerCase())),
      )
    );
    if (!feeds.length) return [];

    const leads: NormalizedLead[] = [];
    for (const feed of feeds) {
      const fetched = await fetchPublicPage(feed.url);
      await logUsage({ provider: "business_feed", endpoint: "feed", httpStatus: fetched ? 200 : 0 });
      if (!fetched) continue;

      const items = parseFeedItems(fetched.body).slice(0, MAX_ITEMS_PER_FEED);
      for (const item of items) {
        const name = extractBusinessName(item.title);
        if (!name || !industryMatchesText(p.industry, item.title, item.description)) continue;

        let phone = "";
        let address = "";
        let website = "";
        if (item.link) {
          const detail = await fetchPublicPage(item.link);
          await logUsage({ provider: "business_feed", endpoint: "item", httpStatus: detail ? 200 : 0 });
          const structured = detail
            ? [...extractJsonLdBusinesses(detail.body, detail.finalUrl), ...extractHCardBusinesses(detail.body, detail.finalUrl)][0]
            : undefined;
          if (structured) {
            phone = structured.phone;
            address = structured.address;
            website = structured.website || website;
          }
          await politeDelay();
        }

        leads.push({
          source: "business_feed",
          source_id: item.link || requestHash({ feed: feed.url, title: item.title, pubDate: item.pubDate }),
          business_name: name,
          category: "",
          industry: p.industry,
          address,
          city: feed.city ?? p.city ?? "",
          state: feed.state ?? p.state ?? "",
          zip: "",
          country: p.country ?? "US",
          phone,
          website,
          email: "",
          latitude: "",
          longitude: "",
          raw_tags: { feedUrl: feed.url, pubDate: item.pubDate, description: item.description },
          captured_at: new Date().toISOString(),
        });
      }
    }
    return leads;
  },
};
