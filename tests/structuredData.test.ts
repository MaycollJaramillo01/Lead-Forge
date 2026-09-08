import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  extractChamberCategoryUrls,
  extractHCardBusinesses,
  extractJsonLdBusinesses,
  extractMicrodataBusinesses,
  extractSitemapUrls,
  structuredDataProvider,
} from "@/lib/providers/structuredData";

const { fetchPublicPage } = vi.hoisted(() => ({ fetchPublicPage: vi.fn() }));
vi.mock("@/lib/providers/scrapeFetch", () => ({
  fetchPublicPage,
  politeDelay: vi.fn(async () => undefined),
  parseJsonArrayEnv: (envVar: string) => {
    const raw = process.env[envVar];
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch {
      return [];
    }
  },
}));
vi.mock("@/lib/usage/log", () => ({ logUsage: vi.fn(async () => undefined), requestHash: vi.fn(() => "hash") }));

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

// Trimmed from a real GrowthZone/ChamberMaster chamber-of-commerce directory
// card (San Antonio Chamber of Commerce, captured live) — real class names
// and itemprop structure, not a guessed template.
const GROWTHZONE_CARD_HTML = `<div class="row gz-cards gz-directory-cards">
  <div class="card gz-directory-card" itemscope itemtype="http://schema.org/LocalBusiness">
    <div class="card-body gz-directory-card-body">
      <h5 class="card-title gz-card-title" itemprop="name">
        <a href="//sanantoniochamberofcommercejanuary182023.growthzoneapp.com/memberdirectory/Details/principle-bmw-of-san-antonio-2859080" itemprop="url">Principle BMW of San Antonio</a>
      </h5>
      <ul class="list-group list-group-flush">
        <li class="list-group-item gz-card-address">
          <a href="https://www.google.com/maps/place/..." class="card-link" itemprop="address" itemscope itemtype="http://schema.org/PostalAddress">
            <span itemprop="streetAddress">153 Treeline Park, Suite 100</span>
            <span itemprop="addressLocality">San Antonio</span>
            <span itemprop="addressRegion">TX</span>
            <span itemprop="postalCode">78209</span>
          </a>
        </li>
        <li class="list-group-item gz-card-phone">
          <a href="tel:2104373977" class="card-link"><span itemprop="telephone">(210) 437-3977</span></a>
        </li>
        <li class="list-group-item gz-card-website">
          <a href="http://www.bmwsa.com/" class="card-link" itemprop="sameAs">Visit Website</a>
        </li>
      </ul>
    </div>
  </div>
</div>`;
const GROWTHZONE_PAGE_URL =
  "https://sanantoniochamberofcommercejanuary182023.growthzoneapp.com/memberdirectory/Search/automotive-marine-576820?cid=480938";

describe("extractMicrodataBusinesses", () => {
  it("extracts a real GrowthZone chamber directory card via itemprop attributes", () => {
    const [b] = extractMicrodataBusinesses(GROWTHZONE_CARD_HTML, GROWTHZONE_PAGE_URL);
    expect(b).toMatchObject({
      name: "Principle BMW of San Antonio",
      phone: "(210) 437-3977",
      address: "153 Treeline Park, Suite 100",
      city: "San Antonio",
      state: "TX",
      zip: "78209",
      category: "localbusiness",
    });
  });

  it("prefers sameAs over url, since GrowthZone points url at its own profile page", () => {
    const [b] = extractMicrodataBusinesses(GROWTHZONE_CARD_HTML, GROWTHZONE_PAGE_URL);
    expect(b.website).toBe("http://www.bmwsa.com/");
  });

  it("drops a website that resolves back to the listing page's own host", () => {
    const html = `<div itemscope itemtype="http://schema.org/LocalBusiness">
      <span itemprop="name">Self-Link Co</span>
      <a itemprop="url" href="/memberdirectory/Details/self-link-co-1">profile</a>
    </div>`;
    const [b] = extractMicrodataBusinesses(html, GROWTHZONE_PAGE_URL);
    expect(b.website).toBe("");
  });

  it("reads an itemprop from a content attribute (meta-tag style) when present", () => {
    const html = `<div itemscope itemtype="http://schema.org/LocalBusiness">
      <span itemprop="name">Meta Phone Co</span>
      <meta itemprop="telephone" content="555-9999">
    </div>`;
    const [b] = extractMicrodataBusinesses(html, "https://example.com");
    expect(b.phone).toBe("555-9999");
  });

  it("maps a specific schema.org subtype into the category field", () => {
    const html = `<div itemscope itemtype="http://schema.org/Plumber"><span itemprop="name">Joe's Plumbing</span></div>`;
    const [b] = extractMicrodataBusinesses(html, "https://example.com");
    expect(b.category).toBe("plumber");
  });

  it("requires a name and ignores non-business itemtypes", () => {
    const html = `<div itemscope itemtype="http://schema.org/BreadcrumbList"><span itemprop="name">Home</span></div>
      <div itemscope itemtype="http://schema.org/LocalBusiness"></div>`;
    expect(extractMicrodataBusinesses(html, "https://example.com")).toEqual([]);
  });

  it("returns [] when the page has no microdata", () => {
    expect(extractMicrodataBusinesses("<html><body>plain page</body></html>", "https://example.com")).toEqual([]);
  });
});

describe("extractChamberCategoryUrls", () => {
  // Fragmento del índice real de una cámara GrowthZone: ambos formatos de
  // path conviven en la plataforma (con y sin guion).
  const INDEX_HTML = `<div class="gz-cards">
    <a href="/member-directory/Search/agriculture-164848">Agriculture</a>
    <a href="/member-directory/Search/arts-culture-164847?cid=999">Arts (subcategoría)</a>
    <a href="/memberdirectory/Search/automotive-marine-576820">Automotive</a>
    <a href="/member-directory/Details/algun-negocio-123">Ficha suelta, no es categoría</a>
    <a href="/eventos">Otra sección</a>
  </div>`;

  it("extrae las URLs de categoría de ambos formatos de path", () => {
    const urls = extractChamberCategoryUrls(INDEX_HTML, "https://camara.growthzoneapp.com/member-directory");
    expect(urls).toContain("https://camara.growthzoneapp.com/member-directory/Search/agriculture-164848");
    expect(urls).toContain("https://camara.growthzoneapp.com/memberdirectory/Search/automotive-marine-576820");
  });

  it("descarta fichas individuales y secciones que no son categorías", () => {
    const urls = extractChamberCategoryUrls(INDEX_HTML, "https://camara.growthzoneapp.com/member-directory");
    expect(urls.some((u) => u.includes("/Details/"))).toBe(false);
    expect(urls.some((u) => u.includes("/eventos"))).toBe(false);
  });

  it("quita el querystring para no repetir la misma categoría por subcategoría", () => {
    const urls = extractChamberCategoryUrls(INDEX_HTML, "https://camara.growthzoneapp.com/member-directory");
    expect(urls.every((u) => !u.includes("?"))).toBe(true);
    // arts-culture aparece una sola vez pese al ?cid
    expect(urls.filter((u) => u.includes("arts-culture")).length).toBe(1);
  });

  it("devuelve [] cuando la página no es un directorio de cámara", () => {
    expect(extractChamberCategoryUrls("<html><body>nada</body></html>", "https://x.com")).toEqual([]);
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

const SAN_ANTONIO_DEFAULT_URL =
  "https://sanantoniochamberofcommercejanuary182023.growthzoneapp.com/memberdirectory/Search/automotive-marine-576820?cid=480938";
const ROOFING_MICRODATA_HTML = `<div itemscope itemtype="http://schema.org/LocalBusiness">
  <span itemprop="name">Alamo Roofing Co</span>
  <span itemprop="telephone">555-1000</span>
</div>`;

describe("structuredDataProvider", () => {
  beforeEach(() => {
    fetchPublicPage.mockReset();
    vi.stubEnv("STRUCTURED_DATA_SOURCES", "");
  });

  it("uses the built-in San Antonio default seed for a matching city/state task", async () => {
    fetchPublicPage.mockResolvedValue({ body: ROOFING_MICRODATA_HTML, status: 200, finalUrl: SAN_ANTONIO_DEFAULT_URL });
    const leads = await structuredDataProvider.discover({ industry: "roofing", city: "San Antonio", state: "TX" });
    expect(fetchPublicPage).toHaveBeenCalledWith(SAN_ANTONIO_DEFAULT_URL);
    expect(leads).toHaveLength(1);
    expect(leads[0].business_name).toBe("Alamo Roofing Co");
  });

  it("skips the default seed (no fetch at all) for a task in a different city", async () => {
    const leads = await structuredDataProvider.discover({ industry: "roofing", city: "Dallas", state: "TX" });
    expect(fetchPublicPage).not.toHaveBeenCalled();
    expect(leads).toEqual([]);
  });

  it("does not leak a city-scoped seed into a ZIP-only task", async () => {
    const leads = await structuredDataProvider.discover({ industry: "roofing", zip: "75201" });
    expect(fetchPublicPage).not.toHaveBeenCalled();
    expect(leads).toEqual([]);
  });

  it("merges an env-configured seed on top of the default", async () => {
    vi.stubEnv(
      "STRUCTURED_DATA_SOURCES",
      JSON.stringify([{ url: "https://extra-directory.example.com/listing/1", city: "San Antonio", state: "TX" }]),
    );
    fetchPublicPage.mockResolvedValue(null);
    await structuredDataProvider.discover({ industry: "roofing", city: "San Antonio", state: "TX" });
    expect(fetchPublicPage).toHaveBeenCalledWith(SAN_ANTONIO_DEFAULT_URL);
    expect(fetchPublicPage).toHaveBeenCalledWith("https://extra-directory.example.com/listing/1");
  });
});
