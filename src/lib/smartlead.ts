export interface SmartleadLeadInput {
  id: string;
  email: string;
  ownerName?: string | null;
  companyName?: string | null;
  website?: string | null;
  phone?: string | null;
  city?: string | null;
  region?: string | null;
  postalCode?: string | null;
  country?: string | null;
  linkedin?: string | null;
  painScore?: number | null;
  recommendedService?: string | null;
  painSignal?: string | null;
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
  processedIds: string[];
  error: string;
  response?: unknown;
}

export type SmartleadSyncResult = SmartleadSyncSuccess | SmartleadSyncFailure;

export interface SmartleadCampaignSummary {
  id: string;
  name: string;
  status: string;
}

export interface ListCampaignsSuccess {
  ok: true;
  campaigns: SmartleadCampaignSummary[];
}

export interface ListCampaignsFailure {
  ok: false;
  status: number;
  error: string;
}

export type ListCampaignsResult = ListCampaignsSuccess | ListCampaignsFailure;

/**
 * Un solo host para toda la API. Antes el listado de campañas pegaba a
 * `server.smartlead.ai` y el push de leads a `api.smartlead.ai`: dos hosts para
 * la misma API v1, y uno de los dos estaba mal. Es override por env porque es
 * el parámetro que hay que poder mover sin re-desplegar si Smartlead cambia el
 * endpoint.
 */
const API_BASE = (process.env.SMARTLEAD_API_BASE?.trim() || "https://server.smartlead.ai/api/v1")
  .replace(/\/+$/, "");

/** Timeout de toda llamada saliente. Era la única integración sin uno: una
 *  conexión colgada bloqueaba el step de Inngest hasta el tope de plataforma y
 *  dejaba el run en 'sending' durante horas. */
const REQUEST_TIMEOUT_MS = 30_000;

/**
 * Smartlead autentica la API v1 con `api_key` como query param. El header
 * Authorization se manda igual porque es inocuo y cubre el caso de que un
 * despliegue esté apuntado a un gateway que sí lo espere.
 */
function apiUrl(path: string, apiKey: string, params: Record<string, string> = {}): string {
  const url = new URL(`${API_BASE}${path}`);
  url.searchParams.set("api_key", apiKey);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url.toString();
}

function apiHeaders(apiKey: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    Accept: "application/json",
    Authorization: `Bearer ${apiKey}`,
  };
}

function campaignLeadsPath(campaignId: string): string {
  return `/campaigns/${encodeURIComponent(campaignId)}/leads`;
}

function parseBody(rawBody: string): unknown {
  if (!rawBody) return null;
  try {
    return JSON.parse(rawBody);
  } catch {
    return rawBody;
  }
}

/** Un fetch abortado lanza; sin esto el error escapaba sin clasificar. */
async function smartleadFetch(
  url: string,
  init: RequestInit,
): Promise<{ status: number; body: unknown } | { status: 0; body: null; error: string }> {
  try {
    const response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return { status: response.status, body: parseBody(await response.text()) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    return {
      status: 0,
      body: null,
      error: timedOut
        ? `Smartlead no respondió en ${REQUEST_TIMEOUT_MS / 1_000} s`
        : `No se pudo contactar a Smartlead: ${message}`,
    };
  }
}

export async function listSmartleadCampaigns(): Promise<ListCampaignsResult> {
  const apiKey = process.env.SMARTLEAD_API_KEY?.trim();
  if (!apiKey) {
    return { ok: false, status: 500, error: "SMARTLEAD_API_KEY is not configured" };
  }

  const result = await smartleadFetch(apiUrl("/campaigns", apiKey), {
    method: "GET",
    headers: apiHeaders(apiKey),
  });
  if ("error" in result) {
    return { ok: false, status: 502, error: result.error };
  }
  if (result.status !== 200) {
    return {
      ok: false,
      status: result.status,
      error: `Smartlead request failed with HTTP ${result.status}`,
    };
  }

  const parsed = result.body ?? [];
  if (!Array.isArray(parsed)) {
    return { ok: false, status: 502, error: "Smartlead returned an unexpected response shape" };
  }

  const campaigns = (parsed as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    name: row.name ? String(row.name) : `Campaign ${String(row.id)}`,
    status: row.status ? String(row.status) : "UNKNOWN",
  }));

  return { ok: true, campaigns };
}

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

function formatLocation(lead: SmartleadLeadInput): string {
  return [lead.city, lead.region, lead.postalCode].filter(Boolean).join(", ") || lead.country || "";
}

function leadPayload(lead: SmartleadLeadInput) {
  const { firstName, lastName } = splitName(lead.ownerName);
  return {
    email: lead.email,
    first_name: firstName,
    last_name: lastName,
    company_name: lead.companyName || lead.website || "Unknown",
    phone_number: lead.phone || "",
    website: lead.website || "",
    location: formatLocation(lead),
    linkedin_profile: lead.linkedin || "",
    custom_fields: {
      "Pain score": lead.painScore ?? 0,
      "Recommended service": lead.recommendedService ?? "",
      "Pain signal": lead.painSignal ?? "",
    },
  };
}

/**
 * Emails que Smartlead dice NO haber aceptado dentro de una respuesta 200.
 * Las listas de rechazo vienen a veces como strings y a veces como objetos,
 * así que se aceptan ambas formas y se ignora lo que no traiga email.
 *
 * `already_added_to_campaign` NO cuenta como rechazo: ese lead sí está en la
 * campaña, que es exactamente lo que queríamos.
 */
const REJECTION_KEYS = [
  "invalid_emails",
  "unsubscribed_leads",
  "blocked_leads",
  "bounced_leads",
] as const;

export function rejectedEmailsFrom(body: unknown): Set<string> {
  const rejected = new Set<string>();
  if (!body || typeof body !== "object") return rejected;
  const record = body as Record<string, unknown>;

  for (const key of REJECTION_KEYS) {
    const value = record[key];
    if (!Array.isArray(value)) continue;
    for (const entry of value) {
      const email = typeof entry === "string"
        ? entry
        : entry && typeof entry === "object"
          ? (entry as Record<string, unknown>).email
          : null;
      if (typeof email === "string" && email.trim()) {
        rejected.add(email.trim().toLowerCase());
      }
    }
  }
  return rejected;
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

  const payload = { lead_list: args.leads.map(leadPayload) };
  const result = await smartleadFetch(apiUrl(campaignLeadsPath(args.campaignId), apiKey), {
    method: "POST",
    headers: apiHeaders(apiKey),
    body: JSON.stringify(payload),
  });

  if ("error" in result) {
    return { ok: false, status: 502, processedIds: [], error: result.error };
  }

  if (result.status !== 200 && result.status !== 201) {
    return {
      ok: false,
      status: result.status,
      processedIds: [],
      error: `Smartlead request failed with HTTP ${result.status}`,
      response: result.body,
    };
  }

  // Un 200 NO significa que Smartlead aceptó todo el lote: el detalle por lead
  // viaja en el cuerpo. Antes se marcaba el lote entero como sincronizado y,
  // como la cola pendiente filtra por synced_to_smartlead = false, los leads
  // rechazados no se reintentaban nunca. Pérdida silenciosa de envío.
  const body = result.body && typeof result.body === "object"
    ? result.body as Record<string, unknown>
    : {};

  const reportedError = typeof body.error === "string" && body.error.trim() ? body.error : null;
  if (reportedError || body.ok === false) {
    return {
      ok: false,
      status: result.status,
      processedIds: [],
      error: reportedError ?? "Smartlead rechazó el lote",
      response: result.body,
    };
  }

  const rejected = rejectedEmailsFrom(body);
  const accepted = args.leads.filter((lead) => !rejected.has(lead.email.trim().toLowerCase()));
  const processedIds = accepted.map((lead) => lead.id);

  // El tope de leads del plan corta la importación a mitad de lote y Smartlead
  // no dice cuáles quedaron fuera. No se puede confirmar nada, así que el lote
  // se reporta como fallido y los leads siguen pendientes para el próximo run.
  if (body.is_lead_limit_exhausted === true) {
    return {
      ok: false,
      status: result.status,
      processedIds: [],
      error: "Smartlead alcanzó el límite de leads del plan; el lote no se pudo confirmar",
      response: result.body,
    };
  }

  if (rejected.size) {
    return {
      ok: false,
      status: result.status,
      processedIds,
      error: `Smartlead rechazó ${rejected.size} lead(s) del lote`,
      response: result.body,
    };
  }

  return {
    ok: true,
    status: result.status,
    processedIds,
    response: result.body,
  };
}
