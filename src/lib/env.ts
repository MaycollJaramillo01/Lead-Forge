import { z } from "zod";

/**
 * Server env contract. Only the variables the app cannot run without are
 * required; optional integrations stay optional so the MVP degrades gracefully.
 * Validated once at boot (see src/instrumentation.ts) so a missing secret fails
 * fast with a clear message instead of a cryptic runtime crash later.
 */
const serverEnvSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL es obligatorio"),
  DIRECT_URL: z.string().min(1).optional(),
  AUTH_SECRET: z.string().min(1, "AUTH_SECRET es obligatorio (genera con: openssl rand -base64 32)"),
});

let validated = false;

export function validateEnv(): void {
  if (validated) return;
  const result = serverEnvSchema.safeParse(process.env);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("\n");
    throw new Error(`Configuración de entorno inválida:\n${issues}\n\nRevisa tu archivo .env`);
  }
  validated = true;
}
