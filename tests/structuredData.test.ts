import { describe, expect, it, vi } from "vitest";
import {
  extractHCardBusinesses,
  extractJsonLdBusinesses,
  extractSitemapUrls,
  structuredDataProvider,
} from "@/lib/providers/structuredData";

describe("extractJsonLdBusinesses", () => {
  it("extracts a LocalBusiness block with a full PostalAddress", () => {
    const html = `<html><head><script type="application/ld+json">
      {"@context":"https://schema.org","@type":"LocalBusiness","name":"Dallas Roof Pros",
       "telephone":"214-555-0100","url":"https://dallasroofpros.com",
       "address":{"@type":"PostalAddress","streetAddress":"100 Main St","addressLocality":"Dallas","addressRegion":"TX","postalCode":"75201"}}
      </script></head><body></body></html>`;
    const [b] = extractJsonLdBusinesses(html, "https://directory.example.com/listing/1");
    expect(b).toMatchObject({
      name: "Dallas Roof Pros",
      phone: "214-555-0100",
      website: "https://dallasroofpros.com",
      address: "100 Main St",
      city: "Dallas",
      state: "TX",
      zip: "75201",
      category: "localbusiness",
    });
  });

  it("maps a specific schema.org subtype into the category field", () => {
    const html = `<script type="application/ld+json">
      {"@type":"RoofingContractor","name":"Acme Roofing","telephone":"555-1111"}
      </script>`;
    const [b] = extractJsonLdBusinesses(html, "https://example.com/acme");
    expect(b.category).toBe("roofingcontractor");
  });

  it("walks an @graph array and skips non-business types", () => {
    const html = `<script type="application/ld+json">
      {"@graph":[
        {"@type":"WebPage","name":"Home"},
        {"@type":"Organization","name":"Joe's Plumbing","telephone":"555-2222"}
      ]}
      </script>`;
    const businesses = extractJsonLdBusinesses(html, "https://example.com");
    expect(businesses).toHaveLength(1);
    expect(businesses[0].name).toBe("Joe's Plumbing");
  });

  it("skips a malformed JSON-LD block instead of throwing", () => {
    const html = `<script type="application/ld+json">{not valid json</script>`;
    expect(() => extractJsonLdBusinesses(html, "https://example.com")).not.toThrow();
    expect(extractJsonLdBusinesses(html, "https://example.com")).toEqual([]);
  });

  it("requires a name and drops unnamed entries", () => {
    const html = `<script type="application/ld+json">{"@type":"LocalBusiness"}</script>`;
    expect(extractJsonLdBusinesses(html, "https://example.com")).toEqual([]);
  });
});

describe("extractHCardBusinesses", () => {
  it("reads an h-card microformat, resolving a relative u-url", () => {
    const html = `<div class="h-card">
      <span class="p-name">Casey's Cleaning Co</span>
      <span class="p-tel">555-3333</span>
      <a class="u-url" href="/business/caseys">site</a>
      <span class="p-locality">Fort Worth</span>
      <span class="p-region">TX</span>
      <span class="p-postal-code">76102</span>
    </div>`;
    const [b] = extractHCardBusinesses(html, "https://chamber.example.com/directory");
    expect(b.name).toBe("Casey's Cleaning Co");
    expect(b.phone).toBe("555-3333");
    expect(b.website).toBe("https://chamber.example.com/business/caseys");
    expect(b.city).toBe("Fort Worth");
  });

  it("returns nothing when there is no h-card on the page", () => {
    expect(extractHCardBusinesses("<html><body>no cards here</body></html>", "https://example.com")).toEqual([]);
  });
});

describe("extractSitemapUrls", () => {
  it("extracts <loc> entries from a plain urlset", () => {
    const xml = `<?xml version="1.0"?><urlset xmlns="https://www.sitemaps.org/schemas/sitemap/0.9">
      <url><loc>https://example.com/business/1</loc></url>
      <url><loc>https://example.com/business/2</loc></url>
    </urlset>`;
    expect(extractSitemapUrls(xml)).toEqual([
      "https://example.com/business/1",
      "https://example.com/business/2",
    ]);
  });

  it("extracts <loc> entries from a sitemap index", () => {
    const xml = `<sitemapindex><sitemap><loc>https://example.com/sitemap-1.xml</loc></sitemap></sitemapindex>`;
    expect(extractSitemapUrls(xml)).toEqual(["https://example.com/sitemap-1.xml"]);
  });
});

describe("structuredDataProvider", () => {
  it("returns [] without fetching anything when no sources are configured", async () => {
    vi.stubEnv("STRUCTURED_DATA_SOURCES", "");
    const leads = await structuredDataProvider.discover({ industry: "roofing", city: "Dallas", state: "TX" });
    expect(leads).toEqual([]);
    vi.unstubAllEnvs();
  });
});
