import { describe, expect, it, vi } from "vitest";
import { businessFeedProvider, extractBusinessName, parseFeedItems } from "@/lib/providers/businessFeed";

describe("parseFeedItems", () => {
  it("parses an RSS 2.0 <item>", () => {
    const xml = `<?xml version="1.0"?><rss><channel><title>Chamber news</title>
      <item>
        <title>New Member: Acme Plumbing LLC</title>
        <link>https://chamber.example.com/news/acme-plumbing</link>
        <description>Please welcome our newest member, offering plumbing services.</description>
        <pubDate>Mon, 01 Jan 2026 00:00:00 GMT</pubDate>
      </item>
    </channel></rss>`;
    const [item] = parseFeedItems(xml);
    expect(item).toMatchObject({
      title: "New Member: Acme Plumbing LLC",
      link: "https://chamber.example.com/news/acme-plumbing",
      description: "Please welcome our newest member, offering plumbing services.",
    });
  });

  it("parses an Atom <entry>, preferring the rel=alternate link", () => {
    const xml = `<feed xmlns="http://www.w3.org/2005/Atom">
      <entry>
        <title>Ribbon Cutting: Dallas Dental Care</title>
        <link rel="self" href="https://journal.example.com/feed"/>
        <link rel="alternate" href="https://journal.example.com/dallas-dental-care"/>
        <summary>New dental office opens downtown.</summary>
        <updated>2026-01-02T00:00:00Z</updated>
      </entry>
    </feed>`;
    const [item] = parseFeedItems(xml);
    expect(item.title).toBe("Ribbon Cutting: Dallas Dental Care");
    expect(item.link).toBe("https://journal.example.com/dallas-dental-care");
    expect(item.description).toBe("New dental office opens downtown.");
  });

  it("skips entries without a title", () => {
    const xml = `<rss><channel><item><link>https://example.com/x</link></item></channel></rss>`;
    expect(parseFeedItems(xml)).toEqual([]);
  });
});

describe("extractBusinessName", () => {
  it("strips common chamber/journal announcement prefixes", () => {
    expect(extractBusinessName("New Member: Acme Plumbing LLC")).toBe("Acme Plumbing LLC");
    expect(extractBusinessName("Ribbon Cutting: Dallas Dental Care")).toBe("Dallas Dental Care");
    expect(extractBusinessName("Welcome our newest member: Joe's Roofing")).toBe("Joe's Roofing");
  });

  it("leaves a title with no recognized prefix unchanged", () => {
    expect(extractBusinessName("Joe's Roofing Wins Award")).toBe("Joe's Roofing Wins Award");
  });
});

describe("businessFeedProvider", () => {
  it("returns [] without fetching anything when no feeds are configured", async () => {
    vi.stubEnv("BUSINESS_FEED_SOURCES", "");
    const leads = await businessFeedProvider.discover({ industry: "roofing", city: "Dallas", state: "TX" });
    expect(leads).toEqual([]);
    vi.unstubAllEnvs();
  });
});
