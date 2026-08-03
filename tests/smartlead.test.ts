import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  listSmartleadCampaigns,
  pushLeadsToSmartlead,
  updateExistingLeadsInSmartlead,
} from "@/lib/smartlead";

const baseLead = {
  id: "1",
  email: "owner@example.com",
  ownerName: "Jane Doe",
  companyName: "Acme Roofing",
  website: "https://acme.example",
  phone: "+19726274828",
  city: "Plano",
  region: "TX",
  postalCode: "75093",
  country: "US",
  linkedin: "https://linkedin.com/company/acme-roofing",
  painScore: 82,
  recommendedService: "email",
};

describe("pushLeadsToSmartlead", () => {
  beforeEach(() => {
    vi.stubEnv("SMARTLEAD_API_KEY", "test-key");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("fails cleanly when SMARTLEAD_API_KEY is not configured", async () => {
    vi.stubEnv("SMARTLEAD_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await pushLeadsToSmartlead({ campaignId: "3742871", leads: [baseLead] });

    expect(result).toEqual({
      ok: false,
      status: 500,
      processedIds: [],
      error: "SMARTLEAD_API_KEY is not configured",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects a blank campaignId without calling the API", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await pushLeadsToSmartlead({ campaignId: "  ", leads: [baseLead] });

    expect(result.ok).toBe(false);
    expect(result).toMatchObject({ status: 400, error: "campaignId is required" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("short-circuits on an empty batch without calling the API", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await pushLeadsToSmartlead({ campaignId: "3742871", leads: [] });

    expect(result).toEqual({
      ok: true,
      status: 200,
      processedIds: [],
      response: { accepted: true, reason: "empty_batch" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the campaign endpoint with a mapped lead_list and marks leads processed on 200", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      text: async () => JSON.stringify({ ok: true, upload_count: 1 }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await pushLeadsToSmartlead({ campaignId: "3742871", leads: [baseLead] });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.smartlead.ai/api/v1/campaigns/3742871/leads");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer test-key");
    const body = JSON.parse(init.body as string);
    expect(body.lead_list).toEqual([
      {
        email: "owner@example.com",
        first_name: "Jane",
        last_name: "Doe",
        company_name: "Acme Roofing",
        phone_number: "+19726274828",
        website: "https://acme.example",
        location: "Plano, TX, 75093",
        linkedin_profile: "https://linkedin.com/company/acme-roofing",
        custom_fields: { "Pain score": 82, "Recommended service": "email" },
      },
    ]);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.status).toBe(200);
      expect(result.processedIds).toEqual(["1"]);
    }
  });

  it("falls back to website, then Unknown, when company_name is missing", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: 201, text: async () => "" });
    vi.stubGlobal("fetch", fetchMock);

    await pushLeadsToSmartlead({
      campaignId: "3742871",
      leads: [{ ...baseLead, companyName: null }],
    });
    let body = JSON.parse(fetchMock.mock.calls[0]![1].body as string);
    expect(body.lead_list[0].company_name).toBe("https://acme.example");

    fetchMock.mockClear();
    await pushLeadsToSmartlead({
      campaignId: "3742871",
      leads: [{ ...baseLead, companyName: null, website: null }],
    });
    body = JSON.parse(fetchMock.mock.calls[0]![1].body as string);
    expect(body.lead_list[0].company_name).toBe("Unknown");
  });

  it("defaults phone/website/linkedin to empty strings and falls back location to country", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: 200, text: async () => "" });
    vi.stubGlobal("fetch", fetchMock);

    await pushLeadsToSmartlead({
      campaignId: "3742871",
      leads: [
        {
          id: "2",
          email: "bare@example.com",
          companyName: "Bare Co",
          country: "US",
        },
      ],
    });

    const body = JSON.parse(fetchMock.mock.calls[0]![1].body as string);
    expect(body.lead_list[0]).toMatchObject({
      phone_number: "",
      website: "",
      location: "US",
      linkedin_profile: "",
    });
  });

  it("does not mark leads processed when Smartlead rejects the API key", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 401,
      text: async () => JSON.stringify({ message: "Invalid API Key" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await pushLeadsToSmartlead({ campaignId: "3742871", leads: [baseLead] });

    expect(result).toMatchObject({
      ok: false,
      status: 401,
      processedIds: [],
      error: "Smartlead request failed with HTTP 401",
      response: { message: "Invalid API Key" },
    });
  });

  it("finds and updates an existing lead with the exact Smartlead custom-field names", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        status: 200,
        text: async () => JSON.stringify({
          total_leads: "1",
          data: [{ lead: { id: 987, email: "owner@example.com" } }],
        }),
      })
      .mockResolvedValueOnce({ status: 200, text: async () => JSON.stringify({ ok: true }) });
    vi.stubGlobal("fetch", fetchMock);

    const result = await updateExistingLeadsInSmartlead({
      campaignId: "3742871",
      leads: [baseLead],
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]![0]).toBe(
      "https://api.smartlead.ai/api/v1/campaigns/3742871/leads/987",
    );
    expect(fetchMock.mock.calls[1]![1].headers.Authorization).toBe("Bearer test-key");
    const updateBody = JSON.parse(fetchMock.mock.calls[1]![1].body as string);
    expect(updateBody.custom_fields).toEqual({
      "Pain score": 82,
      "Recommended service": "email",
    });
    expect(result).toMatchObject({ ok: true, processedIds: ["1"] });
  });
});

describe("listSmartleadCampaigns", () => {
  beforeEach(() => {
    vi.stubEnv("SMARTLEAD_API_KEY", "test-key");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("fails cleanly when SMARTLEAD_API_KEY is not configured", async () => {
    vi.stubEnv("SMARTLEAD_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await listSmartleadCampaigns();

    expect(result).toEqual({ ok: false, status: 500, error: "SMARTLEAD_API_KEY is not configured" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps the campaigns list on success", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      text: async () =>
        JSON.stringify([
          { id: 3742871, name: "Campea Prueba LeadForge", status: "DRAFTED" },
          { id: 99, status: "ACTIVE" },
        ]),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await listSmartleadCampaigns();

    expect(fetchMock).toHaveBeenCalledWith(
      "https://server.smartlead.ai/api/v1/campaigns",
      { method: "GET", headers: { Accept: "application/json", Authorization: "Bearer test-key" } },
    );
    expect(result).toEqual({
      ok: true,
      campaigns: [
        { id: "3742871", name: "Campea Prueba LeadForge", status: "DRAFTED" },
        { id: "99", name: "Campaign 99", status: "ACTIVE" },
      ],
    });
  });

  it("surfaces an invalid API key as a failure instead of throwing", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 401,
      text: async () => JSON.stringify({ message: "Invalid API Key" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await listSmartleadCampaigns();

    expect(result).toEqual({
      ok: false,
      status: 401,
      error: "Smartlead request failed with HTTP 401",
    });
  });
});