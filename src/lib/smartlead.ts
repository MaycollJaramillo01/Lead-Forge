export interface SmartleadLeadInput {
  id: string;
  email: string;
  ownerName?: string | null;
  companyName?: string | null;
  website?: string | null;
  painScore?: number | null;
  recommendedService?: string | null;
}

export interface PushLeadsArgs {
  campaignId: string;
  leads: SmartleadLeadInput[];
}

export interface SmartleadSyncSuccess {
  ok: true;
  status: number;
  processedIds: string[];
  response: unknown;
}

export interface SmartleadSyncFailure {
  ok: false;
  status: number;
  processedIds: [];
  error: string;
  response?: unknown;
}

export type SmartleadSyncResult = SmartleadSyncSuccess | SmartleadSyncFailure;

function splitName(fullName: string | null | undefined): {
  firstName: string;
  lastName: string;
} {
  const parts = String(fullName ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return {
    firstName: parts[0] ?? "",
    lastName: parts.slice(1).join(" "),
  };
}

function campaignEndpoint(campaignId: string, apiKey: string): string {
  const safeCampaignId = encodeURIComponent(campaignId);
  const safeApiKey = encodeURIComponent(apiKey);
  return `https://server.smartlead.ai/api/v1/campaigns/${safeCampaignId}/leads?api_key=${safeApiKey}`;
}

export async function pushLeadsToSmartlead(args: PushLeadsArgs): Promise<SmartleadSyncResult> {
  const apiKey = process.env.SMARTLEAD_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      status: 500,
      processedIds: [],
      error: "SMARTLEAD_API_KEY is not configured",
    };
  }

  if (!args.campaignId.trim()) {
    return {
      ok: false,
      status: 400,
      processedIds: [],
      error: "campaignId is required",
    };
  }

  if (!args.leads.length) {
    return {
      ok: true,
      status: 200,
      processedIds: [],
      response: { accepted: true, reason: "empty_batch" },
    };
  }

  const payload = {
    lead_list: args.leads.map((lead) => {
      const { firstName, lastName } = splitName(lead.ownerName);
      return {
        email: lead.email,
        first_name: firstName,
        last_name: lastName,
        company_name: lead.companyName || lead.website || "Unknown",
        custom_fields: {
          pain_score: lead.painScore ?? 0,
          recommended_service: lead.recommendedService ?? "",
        },
      };
    }),
  };

  const response = await fetch(campaignEndpoint(args.campaignId, apiKey), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
  });

  let parsedBody: unknown = null;
  const rawBody = await response.text();
  if (rawBody) {
    try {
      parsedBody = JSON.parse(rawBody);
    } catch {
      parsedBody = rawBody;
    }
  }

  if (response.status !== 200 && response.status !== 201) {
    return {
      ok: false,
      status: response.status,
      processedIds: [],
      error: `Smartlead request failed with HTTP ${response.status}`,
      response: parsedBody,
    };
  }

  return {
    ok: true,
    status: response.status,
    processedIds: args.leads.map((lead) => lead.id),
    response: parsedBody,
  };
}
