import { z } from "zod";

const serverEnvSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL es obligatorio"),
  DIRECT_URL: z.string().min(1).optional(),
  AUTH_SECRET: z.string().min(1, "AUTH_SECRET es obligatorio (genera con: openssl rand -base64 32)"),

  INNGEST_EVENT_KEY: z.string().optional().default(""),
  INNGEST_SIGNING_KEY: z.string().optional().default(""),

  OVERPASS_ENDPOINT: z.string().optional().default("https://overpass-api.de/api/interpreter"),
  GEOAPIFY_API_KEY: z.string().optional().default(""),
  LEAD_AUDIT_LIMIT: z.coerce.number().int().min(0).max(50).optional().default(20),
  SCRAPE_DEDUP_DAYS: z.coerce.number().int().min(0).optional().default(30),
  SCRAPE_TASK_CONCURRENCY: z.coerce.number().int().min(1).optional().default(6),
  PERSISTENT_SOURCE_FALLBACK_THRESHOLD: z.coerce.number().int().min(0).optional().default(15),
  DAILY_NICHE_MARKETS: z.coerce.number().int().min(1).optional().default(5),
  DAILY_NICHE_INDUSTRIES: z.coerce.number().int().min(1).optional().default(4),

  VOLUME_BATCH_CITIES: z.coerce.number().int().min(1).optional().default(10),
  VOLUME_BATCH_INDUSTRIES: z.coerce.number().int().min(1).optional().default(8),
  DAILY_LEAD_GOAL: z.coerce.number().int().min(1).optional().default(2000),
  PAGESPEED_API_KEY: z.string().optional().default(""),
  CRUX_API_KEY: z.string().optional().default(""),
  CENSUS_API_KEY: z.string().optional().default(""),

  STRUCTURED_DATA_SOURCES: z.string().optional().default(""),
  CHAMBER_DIRECTORY_SOURCES: z.string().optional().default(""),
  LICENSE_REGISTRY_SOURCES: z.string().optional().default(""),
  BUSINESS_FEED_SOURCES: z.string().optional().default(""),

  HUNTER_API_KEY: z.string().optional().default(""),
  EMAIL_ENRICHMENT_DAILY_LIMIT: z.coerce.number().int().min(1).optional().default(67),

  GOOGLE_PLACES_API_KEY: z.string().optional().default(""),
  GOOGLE_PLACES_MAX_QUERIES: z.coerce.number().int().min(1).max(3).optional().default(3),

  SMARTLEAD_API_KEY: z.string().optional().default(""),
  SMARTLEAD_READY_TARGET: z.coerce.number().int().min(1).optional().default(500),
  SMARTLEAD_AUTO_ENRICH_BATCH_SIZE: z.coerce.number().int().min(1).optional().default(20),

  NVIDIA_API_KEY: z.string().optional().default(""),
  NVIDIA_BASE_URL: z.string().url().optional().default("https://integrate.api.nvidia.com/v1"),
  NEMOTRON_MODEL: z.string().optional().default("nvidia/llama-3.3-nemotron-super-49b-v1"),

  BUDGET_PAGESPEED_DAILY: z.coerce.number().int().min(0).optional().default(25),
  BUDGET_GEOAPIFY_DAILY: z.coerce.number().int().min(0).optional().default(3000),
  BUDGET_HUNTER_MONTHLY: z.coerce.number().int().min(0).optional().default(2000),
  BUDGET_GOOGLE_PLACES_MONTHLY: z.coerce.number().int().min(0).optional().default(900),
  BUDGET_NEMOTRON_DAILY: z.coerce.number().int().min(0).optional().default(40),

  OWNER_USER_ID: z.string().uuid().optional().default("00000000-0000-0000-0000-000000000000"),
  VERCEL_ENV: z.string().optional(),
  VERCEL_PROJECT_PRODUCTION_URL: z.string().optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let validated = false;
let cachedEnv: ServerEnv | null = null;

export function validateEnv(): ServerEnv {
  if (validated && cachedEnv) return cachedEnv;
  const result = serverEnvSchema.safeParse(process.env);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("\n");
    throw new Error(`Configuración de entorno inválida:\n${issues}\n\nRevisa tu archivo .env`);
  }
  validated = true;
  cachedEnv = result.data;
  return result.data;
}

export function getEnv(): ServerEnv {
  if (cachedEnv) return cachedEnv;
  return validateEnv();
}
