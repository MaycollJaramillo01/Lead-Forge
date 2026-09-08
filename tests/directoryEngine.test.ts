import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  discoverFromDirectorySources,
  parseDirectoryPage,
  resolveNextPage,
  type DirectorySource,
} from "@/lib/providers/directoryEngine";

const ROW_HTML = `<table>
  <tr class="member-row">
    <td class="member-name"><a href="/member/acme-roofing">Acme Roofing LLC</a></td>
    <td class="member-category">Roofing Contractor</td>
    <td class="member-phone">555-1000</td>
    <td class="member-website"><a href="https://acmeroofing.com">Website</a></td>
  </tr>
  <tr class="member-row">
    <td class="not-a-name-cell">Unnamed placeholder row</td>
  </tr>
  <a class="next-page" href="/directory?page=2">Next</a>
</table>`;

const SOURCE: DirectorySource = {
  id: "test-chamber",
  listUrl: "https://chamber.example.com/directory?page=1",
  rowSelector: "tr.member-row",
  nameSelector: ".member-name",
  categorySelector: ".member-category",
  phoneSelector: ".member-phone",
  websiteSelector: ".member-website a",
  linkSelector: ".member-name a",
  city: "Dallas",
  state: "TX",
};

describe("parseDirectoryPage", () => {
  it("extracts rows and resolves relative hrefs against baseUrl", () => {
    const entries = parseDirectoryPage(ROW_HTML, "https://chamber.example.com/directory", SOURCE);
    expect(entries).toHaveLength(1); // the second row has no name and is dropped
    expect(entries[0]).toMatchObject({
      name: "Acme Roofing LLC",
      category: "Roofing Contractor",
      phone: "555-1000",
      website: "https://acmeroofing.com/",
      detailUrl: "https://chamber.example.com/member/acme-roofing",
    });
  });

  it("falls back to the source's own city/state when no selector is configured", () => {
    const [entry] = parseDirectoryPage(ROW_HTML, "https://chamber.example.com/directory", SOURCE);
    expect(entry.city).toBe("Dallas");
    expect(entry.state).toBe("TX");
  });
});

describe("resolveNextPage", () => {
  it("resolves the next-page link relative to the current page", () => {
    const next = resolveNextPage(ROW_HTML, "https://chamber.example.com/directory", "a.next-page");
    expect(next).toBe("https://chamber.example.com/directory?page=2");
  });

  it("returns null when no selector is configured or no link is found", () => {
    expect(resolveNextPage(ROW_HTML, "https://chamber.example.com/directory", undefined)).toBeNull();
    expect(resolveNextPage("<html></html>", "https://chamber.example.com/directory", "a.next-page")).toBeNull();
  });
});

const { fetchPublicPage } = vi.hoisted(() => ({ fetchPublicPage: vi.fn() }));
vi.mock("@/lib/providers/scrapeFetch", () => ({
  fetchPublicPage,
  politeDelay: vi.fn(async () => undefined),
}));
vi.mock("@/lib/usage/log", () => ({ logUsage: vi.fn(async () => undefined) }));

describe("discoverFromDirectorySources", () => {
  beforeEach(() => {
    fetchPublicPage.mockReset();
    fetchPublicPage.mockResolvedValue({
      body: ROW_HTML,
      status: 200,
      finalUrl: "https://chamber.example.com/directory",
    });
  });

  it("scrapes a source matching the task's city/state and tags leads with the requested industry", async () => {
    const leads = await discoverFromDirectorySources([SOURCE], "chamber_directory", {
      industry: "roofing",
      city: "Dallas",
      state: "TX",
    });
    expect(leads).toHaveLength(1);
    expect(leads[0]).toMatchObject({ source: "chamber_directory", industry: "roofing", business_name: "Acme Roofing LLC" });
  });

  it("skips a source scoped to a different city", async () => {
    const leads = await discoverFromDirectorySources([SOURCE], "chamber_directory", {
      industry: "roofing",
      city: "Austin",
      state: "TX",
    });
    expect(leads).toEqual([]);
    expect(fetchPublicPage).not.toHaveBeenCalled();
  });

  it("does not use a city-scoped source for a ZIP-only task", async () => {
    const leads = await discoverFromDirectorySources([SOURCE], "chamber_directory", {
      industry: "roofing",
    });
    expect(leads).toEqual([]);
    expect(fetchPublicPage).not.toHaveBeenCalled();
  });

  it("drops rows whose category/name don't match the requested industry", async () => {
    const leads = await discoverFromDirectorySources([SOURCE], "chamber_directory", {
      industry: "dental",
      city: "Dallas",
      state: "TX",
    });
    expect(leads).toEqual([]);
  });

  it("stops paginating once the source's maxPages cap is hit", async () => {
    await discoverFromDirectorySources(
      [{ ...SOURCE, nextPageSelector: "a.next-page", maxPages: 2 }],
      "chamber_directory",
      { industry: "roofing", city: "Dallas", state: "TX" },
    );
    expect(fetchPublicPage).toHaveBeenCalledTimes(2);
  });
});
