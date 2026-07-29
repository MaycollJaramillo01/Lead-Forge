import { chatCompletion, stripReasoning, type ChatMessage } from "@/lib/providers/nemotron";

/**
 * Structured input for a call brief. It carries only observable signals already
 * present on the lead — no protected traits, no inferred data. The route builds
 * this from the stored audit/score so the prompt never sees raw DB rows.
 */
export interface CallBriefInput {
  name: string;
  category?: string | null;
  city?: string | null;
  region?: string | null;
  hasWebsite: boolean;
  website?: string | null;
  pageSpeedScore?: number | null; // 0..100
  hasSsl?: boolean | null;
  isMobileFriendly?: boolean | null;
  cheapBuilder?: boolean | null;
  recommendedService?: string | null; // "website" | "ads"
  opportunityScore?: number | null;
  opportunityBand?: string | null;
  painScore?: number | null;
  pageSpeedIssues?: string[];
  rating?: number | null;
  reviewsCount?: number | null;
  /** Extra human-readable signals already stored on the lead (pain_signals). */
  extraSignals?: string[];
}

export interface CallBriefObjection {
  objection: string;
  response: string;
}

export interface CallBrief {
  summary: string;
  opener: string;
  needContext: string[];
  valuePitch: string;
  objections: CallBriefObjection[];
  closing: string;
}

/**
 * Turns the stored audit into plain-Spanish need statements the caller can use.
 * Deterministic and honest: it only describes gaps the audit actually observed.
 */
export function buildNeedSignals(input: CallBriefInput): string[] {
  const signals: string[] = [];

  if (!input.hasWebsite) {
    signals.push(
      "No tiene sitio web: hoy no aparece cuando un cliente lo busca en Google y esas búsquedas se las lleva la competencia.",
    );
  } else {
    if (input.pageSpeedScore != null && input.pageSpeedScore < 65) {
      signals.push(
        `El sitio carga lento (PageSpeed ${input.pageSpeedScore}/100): muchos visitantes se van antes de que termine de abrir.`,
      );
    }
    if (input.hasSsl === false) {
      signals.push(
        'El sitio no tiene HTTPS/SSL: el navegador lo marca como "no seguro" y eso ahuyenta clientes.',
      );
    }
    if (input.isMobileFriendly === false) {
      signals.push(
        "El sitio no está adaptado al celular, que es donde ocurre la mayoría de las búsquedas locales.",
      );
    }
    if (input.cheapBuilder === true) {
      signals.push(
        "El sitio está hecho con un constructor básico y se ve poco profesional frente a la competencia.",
      );
    }
  }

  if (input.rating != null && (input.reviewsCount ?? 0) >= 5) {
    signals.push(
      `Tiene ${input.reviewsCount} reseñas con ${input.rating.toFixed(1)}★: hay demanda real que puede capitalizar mejor en digital.`,
    );
  }

  for (const issue of input.pageSpeedIssues ?? []) {
    const clean = issue.trim();
    if (clean && !signals.some((signal) => signal.toLowerCase().includes(clean.toLowerCase()))) {
      signals.push(`Problema de rendimiento observado: ${clean}.`);
    }
  }

  for (const extra of input.extraSignals ?? []) {
    const clean = extra.trim();
    if (clean && !signals.some((s) => s.toLowerCase().includes(clean.toLowerCase()))) {
      signals.push(clean);
    }
  }

  return signals;
}

/** Builds the system + user messages. Pure, so the prompt is unit-testable. */
export function buildCallBriefPrompt(input: CallBriefInput): ChatMessage[] {
  const signals = buildNeedSignals(input);
  const location = [input.city, input.region].filter(Boolean).join(", ");
  const serviceFocus =
    input.recommendedService === "ads"
      ? "campañas de Google Ads para atraer clientes con rapidez"
      : "un sitio web profesional que capte los clientes que hoy se pierden";

  const system = [
    "Eres un coach de ventas B2B para una agencia digital que vende sitios web y campañas de Google Ads a PyMEs locales.",
    "Preparas al vendedor ANTES de una llamada telefónica en frío: le das contexto claro de la necesidad digital detectada y cómo conducir la conversación.",
    "Reglas: escribe en español neutro; sé concreto, honesto y para nada agresivo; básate SOLO en las señales provistas y NO inventes métricas, cifras ni hechos; nunca prometas resultados garantizados.",
    "La apertura, al menos una respuesta a objeciones y el cierre deben conectar con una señal observada; no basta con insertar el nombre del negocio en una plantilla.",
    "Responde ÚNICAMENTE con un objeto JSON válido, sin markdown y sin ```, con esta forma exacta:",
    '{"summary": string, "opener": string, "needContext": string[], "valuePitch": string, "objections": [{"objection": string, "response": string}], "closing": string}',
    "summary: una frase sobre quién es el negocio y la oportunidad central. opener: cómo abrir la llamada de forma natural y humana. needContext: 2 a 4 puntos del problema digital y por qué le cuesta clientes. valuePitch: la propuesta concreta orientada al servicio recomendado. objections: 2 o 3 objeciones probables, cada una con su respuesta breve. closing: el siguiente paso sugerido para cerrar la llamada.",
  ].join("\n");

  const user = [
    `Negocio: ${input.name}`,
    input.category ? `Rubro: ${input.category}` : null,
    location ? `Ubicación: ${location}` : null,
    `Tiene sitio web: ${input.hasWebsite ? (input.website ?? "sí") : "no"}`,
    input.opportunityBand
      ? `Prioridad comercial: ${input.opportunityBand} (score ${input.opportunityScore ?? 0}/100)`
      : null,
    input.painScore != null ? `Pain score observado: ${input.painScore}/100` : null,
    `Servicio recomendado: ${serviceFocus}`,
    "",
    "Señales de necesidad detectadas:",
    ...(signals.length
      ? signals.map((s) => `- ${s}`)
      : ["- (sin señales digitales claras; enfoca la llamada en descubrir su situación actual)"]),
    "",
    "Genera el brief de llamada en JSON.",
  ]
    .filter((line): line is string => line !== null)
    .join("\n");

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

/** Extracts the outermost {…} block so stray prose around the JSON is tolerated. */
function extractJsonObject(text: string): string | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  return text.slice(start, end + 1);
}

/**
 * Defensively parses the model output into a CallBrief. Returns null when the
 * payload is not usable so the caller can fall back to showing the raw text.
 */
export function parseCallBrief(raw: string): CallBrief | null {
  const json = extractJsonObject(stripReasoning(raw));
  if (!json) return null;

  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;

  const str = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
  const strList = (value: unknown): string[] =>
    Array.isArray(value)
      ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0).map((item) => item.trim())
      : [];

  const objections = Array.isArray(record.objections)
    ? (record.objections as unknown[])
        .map((item) => {
          const obj = (item ?? {}) as Record<string, unknown>;
          return { objection: str(obj.objection), response: str(obj.response) };
        })
        .filter((item) => item.objection && item.response)
    : [];

  const brief: CallBrief = {
    summary: str(record.summary),
    opener: str(record.opener),
    needContext: strList(record.needContext),
    valuePitch: str(record.valuePitch),
    objections,
    closing: str(record.closing),
  };

  // Reject an empty shell: it means the model didn't answer in the agreed shape.
  if (!brief.opener && !brief.valuePitch && brief.needContext.length === 0) return null;
  return brief;
}

export interface CallBriefResult {
  brief: CallBrief | null;
  raw: string;
}

/** Generates a call brief for the salesperson who will phone this lead. */
export async function generateCallBrief(input: CallBriefInput): Promise<CallBriefResult> {
  const raw = await chatCompletion(buildCallBriefPrompt(input), {
    temperature: 0.5,
    maxTokens: 900,
  });
  return { brief: parseCallBrief(raw), raw };
}
