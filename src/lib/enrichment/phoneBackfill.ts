import { runAudit } from "@/lib/audit";
import { getSql } from "@/lib/db";
import { normalizePhone } from "@/lib/normalize";
import { resolveLeadTimeZone } from "@/lib/outreach/channel";
import type { SupportedCountry } from "@/lib/providers/types";

/**
 * Recupera teléfonos auditando sitios de leads que tienen web pero no
 * teléfono, desacoplado de la captura.
 *
 * Por qué existe: la auditoría durante la captura está topada a 20 sitios por
 * tarea (50 como máximo), y el volumen la deja atrás dos órdenes de magnitud —
 * medido en Birmingham: 1.627 leads capturados en una tarea, o sea 1,2% de
 * cobertura. Ese volumen SÍ es convertible: el sitio oficial suele publicar el
 * teléfono. Corriendo continuo, el stock capturado se vuelve llamable sin
 * capturar un lead más. Medido en vivo sobre Reino Unido: 6 de 25 sitios
 * (24%) devolvieron teléfono.
 *
 * Ordena por score de oportunidad para que el presupuesto de auditoría se
 * gaste primero en los leads que más valen.
 */
export interface PhoneBackfillResult {
  audited: number;
  phonesRecovered: number;
  failed: number;
}

interface Candidate {
  id: string;
  website: string;
  country: string;
  region: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
}

export async function runPhoneBackfill(
  limit: number,
  country?: string | null,
): Promise<PhoneBackfillResult> {
  const sql = getSql();
  const safeLimit = Math.max(1, Math.min(500, Math.trunc(limit)));
  const rows = (await sql`
    SELECT id::text AS id, website, COALESCE(country, 'US') AS country,
           region, city, latitude, longitude
    FROM leads
    WHERE phone_e164 IS NULL
      AND NULLIF(TRIM(website), '') IS NOT NULL
      AND audited_at IS NULL
      AND is_active IS DISTINCT FROM FALSE
      AND (${country ?? null}::text IS NULL OR COALESCE(country, 'US') = ${country ?? null})
    ORDER BY opportunity_score DESC NULLS LAST, created_at ASC
    LIMIT ${safeLimit}
  `) as unknown as Candidate[];

  let audited = 0;
  let phonesRecovered = 0;
  let failed = 0;

  // Secuencial a propósito: runAudit llama PageSpeed, cuya cuota por minuto
  // ya se tropezó con 4 auditorías simultáneas.
  for (const lead of rows) {
    try {
      const audit = await runAudit(lead.website);
      const phone = normalizePhone(audit.publicPhone, lead.country as SupportedCountry);
      const timeZone = phone
        ? resolveLeadTimeZone(lead.country, lead.region, lead.latitude, lead.longitude, lead.city)
        : null;
      await sql`
        UPDATE leads SET
          audit_data = ${JSON.stringify(audit)}::jsonb,
          audited_at = NOW(),
          phone = COALESCE(${phone || null}, phone),
          phone_e164 = COALESCE(${phone || null}, phone_e164),
          phone_timezone = COALESCE(${timeZone}, phone_timezone),
          updated_at = NOW()
        WHERE id = ${lead.id}::bigint
      `;
      audited += 1;
      if (phone) phonesRecovered += 1;
    } catch (error) {
      failed += 1;
      console.error("[phone-backfill]", lead.id, error instanceof Error ? error.message.slice(0, 160) : error);
    }
  }

  return { audited, phonesRecovered, failed };
}
