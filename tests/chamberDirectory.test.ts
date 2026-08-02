import { beforeEach, describe, expect, it, vi } from "vitest";
import { chamberDirectoryProvider } from "@/lib/providers/chamberDirectory";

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
vi.mock("@/lib/usage/log", () => ({ logUsage: vi.fn(async () => undefined) }));

const RENO_ROOFING_URL = "https://renosparkschamberofcommerce.growthzoneapp.com/member-directory/Search/roofing-684999";

const ROOFING_CARD_HTML = `<div class="card gz-directory-card" itemscope itemtype="http://schema.org/LocalBusiness">
  <h5 class="gz-card-title" itemprop="name">Gurr's Roofing, Heating, & Sheet Metal</h5>
  <span itemprop="telephone">(775) 358-1711</span>
  <div class="gz-card-cat"><span class="gz-cat">Roofing</span></div>
</div>`;

describe("chamberDirectoryProvider", () => {
  beforeEach(() => {
    fetchPublicPage.mockReset();
    fetchPublicPage.mockResolvedValue(null);
    vi.stubEnv("CHAMBER_DIRECTORY_SOURCES", "");
  });

  it("uses the built-in Reno-Sparks default source for a matching city + industry", async () => {
    fetchPublicPage.mockImplementation(async (url: string) =>
      url === RENO_ROOFING_URL ? { body: ROOFING_CARD_HTML, status: 200, finalUrl: url } : null,
    );
    const leads = await chamberDirectoryProvider.discover({ industry: "roofing", city: "Reno", state: "NV" });
    expect(fetchPublicPage).toHaveBeenCalledWith(RENO_ROOFING_URL);
    expect(leads).toHaveLength(1);
    expect(leads[0]).toMatchObject({
      source: "chamber_directory",
      business_name: "Gurr's Roofing, Heating, & Sheet Metal",
      city: "Reno",
      state: "NV",
    });
  });

  it("does not fetch any default source for a city none of them are scoped to", async () => {
    const leads = await chamberDirectoryProvider.discover({ industry: "roofing", city: "Miami", state: "FL" });
    expect(fetchPublicPage).not.toHaveBeenCalled();
    expect(leads).toEqual([]);
  });

  it("merges an env-configured source on top of the defaults", async () => {
    vi.stubEnv(
      "CHAMBER_DIRECTORY_SOURCES",
      JSON.stringify([{
        id: "extra-chamber",
        listUrl: "https://extra-chamber.example.com/directory",
        rowSelector: ".row",
        nameSelector: ".name",
        city: "Reno",
        state: "NV",
      }]),
    );
    await chamberDirectoryProvider.discover({ industry: "roofing", city: "Reno", state: "NV" });
    expect(fetchPublicPage).toHaveBeenCalledWith(RENO_ROOFING_URL);
    expect(fetchPublicPage).toHaveBeenCalledWith("https://extra-chamber.example.com/directory");
  });
});
