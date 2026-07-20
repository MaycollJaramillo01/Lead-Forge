import { describe, expect, it } from "vitest";
import { detectNationalChain, isSmallBusinessLead } from "@/lib/markets/chains";

describe("detectNationalChain", () => {
  it("flags big-box chains by name, with prefixes and articles", () => {
    expect(detectNationalChain({ businessName: "The Home Depot" }).isChain).toBe(true);
    expect(detectNationalChain({ businessName: "Lowe's Home Improvement" }).isChain).toBe(true);
    expect(detectNationalChain({ businessName: "Walmart Supercenter" }).isChain).toBe(true);
    expect(detectNationalChain({ businessName: "McDonald's" }).isChain).toBe(true);
  });

  it("flags OSM/Geoapify brand tags even for unlisted chains", () => {
    const r = detectNationalChain({
      businessName: "Ferretería Central",
      rawTags: { "brand:wikidata": "Q864407" },
    });
    expect(r).toEqual({ isChain: true, reason: "brand_tag" });
  });

  it("flags corporate store-locator websites", () => {
    const r = detectNationalChain({
      businessName: "Hardware Store",
      website: "http://stores.lowes.com/lowes/cgi/site?site=2928",
    });
    expect(r).toEqual({ isChain: true, reason: "corporate_domain" });
  });

  it("flags store numbers in the name", () => {
    expect(detectNationalChain({ businessName: "Great Clips #204" }).isChain).toBe(true);
  });

  it("flags UK chains", () => {
    expect(detectNationalChain({ businessName: "B&Q" }).isChain).toBe(true);
    expect(detectNationalChain({ businessName: "Screwfix" }).isChain).toBe(true);
  });

  it("lets small businesses through", () => {
    expect(detectNationalChain({ businessName: "Jimenez Roofing LLC" }).isChain).toBe(false);
    expect(detectNationalChain({ businessName: "Tacos El Güero" }).isChain).toBe(false);
    expect(detectNationalChain({
      businessName: "Martinez Plumbing",
      website: "https://martinezplumbing.com",
    }).isChain).toBe(false);
  });

  it("does not flag SMBs whose names contain generic brand words", () => {
    expect(detectNationalChain({ businessName: "Target Pest Control" }).isChain).toBe(false);
    expect(detectNationalChain({ businessName: "Shell's Diner" }).isChain).toBe(false);
    expect(detectNationalChain({ businessName: "Casey's Plumbing LLC" }).isChain).toBe(false);
    expect(detectNationalChain({ businessName: "Budget Movers of El Paso" }).isChain).toBe(false);
    expect(detectNationalChain({ businessName: "McDonald's Plumbing" }).isChain).toBe(false);
  });

  it("still flags generic-word brands on exact match", () => {
    expect(detectNationalChain({ businessName: "Target" }).isChain).toBe(true);
    expect(detectNationalChain({ businessName: "Shell" }).isChain).toBe(true);
  });
});

describe("isSmallBusinessLead", () => {
  it("filters chains and keeps independents", () => {
    const chain = { business_name: "The Home Depot", website: "https://www.homedepot.com/l/el-paso", raw_tags: { brand: "The Home Depot" } };
    const smb = { business_name: "Instalaciones García", website: "https://instalacionesgarcia.com", raw_tags: {} };
    expect(isSmallBusinessLead(chain)).toBe(false);
    expect(isSmallBusinessLead(smb)).toBe(true);
  });
});
