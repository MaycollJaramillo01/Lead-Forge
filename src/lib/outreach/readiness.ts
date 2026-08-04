import { getSql } from "@/lib/db";
import { gbEmailEnabled } from "./emailCompliance";

/**
 * Cuántos leads saldrían realmente en cada export de campaña, y qué bloquea
 * al resto. Los predicados replican exactamente los de
 * src/app/api/leads/export/route.ts (mismas condiciones SQL + la preferencia
 * de canal de classifyChannel), para que el panel no prometa filas que el
 * CSV después no trae. Si cambian las reglas del export, cambian acá también.
 *
 * ponytail: contact_suppressions queda global a propósito, no por subcuenta.
 * Una baja o un DNC es una obligación legal frente a la persona, no frente al
 * workspace: si se suprime en una subcuenta debe suprimirse en todas.
 */
export interface LaneReadiness {
  /** Filas que bajaría el CSV de esta campaña ahora mismo. */
  ready: number;
  /** Por qué el resto no sale, en orden de cuán accionable es. */
  blockers: Array<{ label: string; count: number; hint?: string }>;
}

export interface OutreachReadiness {
  call: LaneReadiness;
  email: LaneReadiness;
  totalLeads: number;
}

export async function getOutreachReadiness(workspaceId: string): Promise<OutreachReadiness> {
  const sql = getSql();
  const rows = await sql`
    WITH base AS (
      SELECT
        l.id,
        -- COALESCE obligatorio: con phone_e164/email_verification_status NULL
        -- el comparador da NULL, y COUNT(*) FILTER descarta NULL en vez de
        -- contarlo como "no cumple" — esos leads desaparecían del panel.
        COALESCE(l.phone_e164 ~ '^\\+[1-9][0-9]{7,14}$', false) AS call_contactable,
        COALESCE(
          NULLIF(COALESCE(l.owner_email, l.email), '') IS NOT NULL
          AND l.email_verification_status = 'verified',
          false
        ) AS email_ready,
        (NULLIF(COALESCE(l.owner_email, l.email), '') IS NOT NULL) AS has_any_email,
        (NULLIF(TRIM(COALESCE(l.website, '')), '') IS NOT NULL) AS has_website,
        (NULLIF(TRIM(COALESCE(l.owner_email, '')), '') IS NOT NULL
          AND NULLIF(TRIM(COALESCE(l.owner_position, '')), '') IS NOT NULL) AS decision_maker,
        -- Base legal por país; espejo de emailCompliance.emailEligibility().
        (
          COALESCE(l.country, 'US') = 'US'
          OR (COALESCE(l.country, 'US') = 'CA' AND NULLIF(TRIM(l.email_source_url), '') IS NOT NULL)
          OR (COALESCE(l.country, 'US') = 'GB' AND ${gbEmailEnabled()} AND NULLIF(TRIM(l.email_source_url), '') IS NOT NULL)
        ) AS email_compliant,
        (l.phone_timezone IS NOT NULL) AS has_timezone,
        COALESCE(l.dnc_status = 'clear', false) AS dnc_clear,
        COALESCE(l.outreach_status = 'not_contacted', true) AS free,
        EXISTS (
          SELECT 1 FROM contact_suppressions cs
          WHERE cs.contact_type = 'phone' AND cs.contact_value = l.phone_e164
        ) AS phone_suppressed,
        EXISTS (
          SELECT 1 FROM contact_suppressions cs
          WHERE cs.contact_type = 'email'
            AND cs.contact_value = LOWER(COALESCE(l.owner_email, l.email))
        ) AS email_suppressed
      FROM leads l
      WHERE LOWER(COALESCE(l.source, '')) <> 'yelp'
        AND l.workspace_id = ${workspaceId}
    ),
    routed AS (
      SELECT *,
        (call_contactable AND (NOT email_ready OR NOT decision_maker)) AS prefers_call,
        (email_ready AND (NOT call_contactable OR decision_maker)) AS prefers_email
      FROM base
    )
    SELECT
      COUNT(*)::int AS total_leads,

      COUNT(*) FILTER (
        WHERE prefers_call AND dnc_clear AND has_timezone AND free AND NOT phone_suppressed
      )::int AS call_ready,
      COUNT(*) FILTER (WHERE NOT call_contactable)::int AS call_no_phone,
      COUNT(*) FILTER (WHERE prefers_call AND free AND NOT dnc_clear)::int AS call_dnc_pending,
      COUNT(*) FILTER (WHERE prefers_call AND free AND dnc_clear AND NOT has_timezone)::int AS call_no_timezone,
      COUNT(*) FILTER (WHERE call_contactable AND NOT free)::int AS call_reserved,
      COUNT(*) FILTER (WHERE call_contactable AND phone_suppressed)::int AS call_suppressed,

      COUNT(*) FILTER (
        WHERE prefers_email AND free AND NOT email_suppressed AND email_compliant
      )::int AS email_ready_count,
      COUNT(*) FILTER (WHERE email_ready AND NOT email_compliant)::int AS email_no_basis,
      COUNT(*) FILTER (WHERE NOT has_any_email AND has_website)::int AS email_enrichable,
      COUNT(*) FILTER (WHERE NOT has_any_email AND NOT has_website)::int AS email_no_path,
      COUNT(*) FILTER (WHERE has_any_email AND NOT email_ready)::int AS email_unverified,
      COUNT(*) FILTER (WHERE email_ready AND NOT free)::int AS email_reserved,
      COUNT(*) FILTER (WHERE email_ready AND email_suppressed)::int AS email_suppressed_count
    FROM routed
  `;
  const r = (rows as Array<Record<string, unknown>>)[0] ?? {};
  const n = (key: string) => Number(r[key] ?? 0);

  return {
    totalLeads: n("total_leads"),
    call: {
      ready: n("call_ready"),
      blockers: [
        {
          label: "Esperando depuración DNC",
          count: n("call_dnc_pending"),
          hint: "Descargá la lista DNC, procesala con el proveedor e importá el resultado.",
        },
        { label: "Sin zona horaria resuelta", count: n("call_no_timezone") },
        { label: "Ya reservados o contactados", count: n("call_reserved") },
        { label: "En lista de supresión", count: n("call_suppressed") },
        { label: "Sin teléfono válido", count: n("call_no_phone") },
      ].filter((b) => b.count > 0),
    },
    email: {
      ready: n("email_ready_count"),
      blockers: [
        {
          label: "Con sitio web, sin email todavía",
          count: n("email_enrichable"),
          hint: "Candidatos a enriquecimiento: buscan email publicado en el sitio oficial.",
        },
        {
          label: "Con email sin verificar",
          count: n("email_unverified"),
          hint: "Solo entra a campaña el buzón verificado.",
        },
        {
          label: "Sin base legal de email (CASL/PECR)",
          count: n("email_no_basis"),
          hint: "CA exige email publicado en el sitio oficial; GB requiere habilitación explícita.",
        },
        { label: "Ya reservados o contactados", count: n("email_reserved") },
        { label: "En lista de supresión", count: n("email_suppressed_count") },
        { label: "Sin email ni sitio web", count: n("email_no_path") },
      ].filter((b) => b.count > 0),
    },
  };
}
