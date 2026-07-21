import axios from "axios";
import { logUsage, withinDailyBudget } from "@/lib/usage/log";

const DEFAULT_BASE_URL = "https://integrate.api.nvidia.com/v1";
const DEFAULT_MODEL = "nvidia/llama-3.3-nemotron-super-49b-v1";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatOptions {
  temperature?: number;
  maxTokens?: number;
  model?: string;
}

/** NVIDIA_API_KEY missing or empty: the feature is off, not broken. */
export class NemotronConfigError extends Error {}
/** Daily call cap reached; degrade instead of burning the testing tier. */
export class NemotronBudgetError extends Error {}

/**
 * Some Nemotron "reasoning" variants prepend a <think>…</think> trace to the
 * answer. Strip it so callers only ever see the final content.
 */
export function stripReasoning(content: string): string {
  return content.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

/**
 * Minimal client for the NVIDIA Build chat-completions endpoint, which is
 * OpenAI-compatible. Shares the usage log and daily budget guard used by every
 * other provider so the free testing tier is never silently exhausted.
 */
export async function chatCompletion(
  messages: ChatMessage[],
  options: ChatOptions = {},
): Promise<string> {
  const apiKey = process.env.NVIDIA_API_KEY;
  if (!apiKey) {
    throw new NemotronConfigError(
      "NVIDIA_API_KEY no está configurada. Añádela a .env para activar la IA.",
    );
  }
  if (!(await withinDailyBudget("nemotron", "BUDGET_NEMOTRON_DAILY"))) {
    throw new NemotronBudgetError(
      "Se alcanzó el tope diario de llamadas al modelo. Intenta mañana o sube BUDGET_NEMOTRON_DAILY.",
    );
  }

  const baseUrl = (process.env.NVIDIA_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, "");
  const model = options.model || process.env.NEMOTRON_MODEL || DEFAULT_MODEL;

  try {
    const res = await axios.post(
      `${baseUrl}/chat/completions`,
      {
        model,
        messages,
        temperature: options.temperature ?? 0.4,
        max_tokens: options.maxTokens ?? 900,
        stream: false,
      },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        timeout: 60_000,
      },
    );
    await logUsage({ provider: "nemotron", endpoint: "chat/completions", httpStatus: res.status });
    const content = res.data?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      throw new Error("El modelo devolvió una respuesta vacía.");
    }
    return stripReasoning(content);
  } catch (err) {
    const status = axios.isAxiosError(err) ? err.response?.status ?? 0 : 0;
    await logUsage({ provider: "nemotron", endpoint: "chat/completions", httpStatus: status });
    if (status === 401 || status === 403) {
      throw new Error("La clave de NVIDIA fue rechazada (401/403). Revisa o regenera NVIDIA_API_KEY.");
    }
    if (status === 429) {
      throw new Error("NVIDIA respondió 429 (límite de peticiones del tier de testing). Intenta de nuevo en unos minutos.");
    }
    throw new Error(
      err instanceof Error ? `Fallo al llamar al modelo: ${err.message}` : "Fallo al llamar al modelo.",
    );
  }
}
