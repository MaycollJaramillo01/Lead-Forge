import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { listSmartleadCampaigns, pushLeadsToSmartlead } from "@/lib/smartlead";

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
    // La API v1 de Smartlead autentica por query param, no por header.
    expect(url).toBe(
      "https://server.smartlead.ai/api/v1/campaigns/3742871/leads?api_key=test-key",
    );
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer test-key");
    expect(init.signal).toBeInstanceOf(AbortSignal);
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
        custom_fields: { "Pain score": 82, "Recommended service": "email", "Pain signal": "" },
      },
    ]);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.status).toBe(200);
      expect(result.processedIds).toEqual(["1"]);
    }
  });

  it("includes Pain signal in custom_fields when provided", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      text: async () => JSON.stringify({ ok: true }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await pushLeadsToSmartlead({
      campaignId: "3742871",
      leads: [{ ...baseLead, painSignal: "Web lenta (42/100)" }],
    });

    const body = JSON.parse(fetchMock.mock.calls[0]![1].body as string);
    expect(body.lead_list[0].custom_fields).toEqual({
      "Pain score": 82,
      "Recommended service": "email",
      "Pain signal": "Web lenta (42/100)",
    });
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

  // Un 200 NO significa que Smartlead aceptó el lote entero. Marcar todo como
  // sincronizado ante cualquier 200 hacía que los leads rechazados salieran de
  // la cola de pendientes para siempre sin haber llegado nunca a la campaña.
  it("does not mark leads Smartlead rejected inside a 200 response", async () => {
    const second = { ...baseLead, id: "2", email: "Bad@Example.com" };
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      text: async () => JSON.stringify({
        ok: true,
        upload_count: 1,
        invalid_emails: ["bad@example.com"],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await pushLeadsToSmartlead({
      campaignId: "3742871",
      leads: [baseLead, second],
    });

    expect(result.ok).toBe(false);
    expect(result.processedIds).toEqual(["1"]);
    expect(result).toMatchObject({ error: "Smartlead rechazó 1 lead(s) del lote" });
  });

  it("reads rejection lists whose entries are objects, not plain emails", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      text: async () => JSON.stringify({
        ok: true,
        unsubscribed_leads: [{ email: "OWNER@example.com", id: 5 }],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await pushLeadsToSmartlead({ campaignId: "3742871", leads: [baseLead] });

    expect(result.processedIds).toEqual([]);
    expect(result.ok).toBe(false);
  });

  // already_added_to_campaign SÍ está en la campaña: eso es éxito, no rechazo.
  it("treats leads already in the campaign as successfully synced", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      text: async () => JSON.stringify({ ok: true, already_added_to_campaign: 1 }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await pushLeadsToSmartlead({ campaignId: "3742871", leads: [baseLead] });

    expect(result.ok).toBe(true);
    expect(result.processedIds).toEqual(["1"]);
  });

  // El tope del plan corta la importación sin decir qué leads quedaron fuera:
  // no se puede confirmar nada, así que nada se marca como enviado.
  it("confirms nothing when Smartlead reports the plan lead limit exhausted", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      text: async () => JSON.stringify({ ok: true, is_lead_limit_exhausted: true }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await pushLeadsToSmartlead({ campaignId: "3742871", leads: [baseLead] });

    expect(result).toMatchObject({ ok: false, processedIds: [] });
  });

  it("surfaces an error reported in the body of a 200", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      text: async () => JSON.stringify({ ok: false, error: "campaign is archived" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await pushLeadsToSmartlead({ campaignId: "3742871", leads: [baseLead] });

    expect(result).toMatchObject({
      ok: false,
      processedIds: [],
      error: "campaign is archived",
    });
  });

  it("reports a network failure instead of throwing", async () => {
    const fetchMock = vi.fn().mockRejectedValue(
      Object.assign(new Error("The operation was aborted due to timeout"), {
        name: "TimeoutError",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await pushLeadsToSmartlead({ campaignId: "3742871", leads: [baseLead] });

    expect(result).toMatchObject({ ok: false, status: 502, processedIds: [] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("no respondió");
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

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://server.smartlead.ai/api/v1/campaigns?api_key=test-key");
    expect(init.method).toBe("GET");
    expect(init.headers.Authorization).toBe("Bearer test-key");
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