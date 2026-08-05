import type { SupportedCountry } from "@/lib/providers/types";

/**
 * Base legal para exportar un email a campaña, por país. Esto NO es asesoría
 * legal: codifica el marco mínimo defendible por régimen, y la política es
 * deliberadamente más estricta cuanto más duro es el régimen sancionador.
 *
 * - US (CAN-SPAM): régimen opt-out. Se puede enviar B2B sin consentimiento
 *   previo, con identificación del remitente, dirección postal y baja
 *   funcional (eso es responsabilidad de la plataforma de envío).
 * - CA (CASL): régimen de consentimiento, multas hasta CAD 10M por
 *   infracción para organizaciones. Vía usada acá: consentimiento IMPLÍCITO
 *   por publicación visible (CASL s.10(9)(b)) — el destinatario publicó su
 *   dirección sin indicar que no quiere mensajes no solicitados y el mensaje
 *   es relevante a su función comercial. Traducido a datos: solo emails con
 *   `email_source_url` (encontrados publicados en el sitio oficial). Un email
 *   de Hunter u otra fuente derivada NO cumple esa vía y queda excluido.
 * - GB (PECR + UK GDPR): las sociedades son "corporate subscribers" con
 *   reglas blandas, pero los sole traders cuentan como personas físicas y
 *   muchas PyMEs objetivo lo son. Como no podemos distinguirlos de forma
 *   fiable, GB queda BLOQUEADO por defecto; se habilita con
 *   EMAIL_COMPLIANCE_ALLOW_GB=true cuando el operador haya definido su
 *   criterio de filtrado de sole traders y su base PECR.
 * - ES (LSSI-CE art. 21 + RGPD): el régimen más duro de los cuatro. El correo
 *   comercial no solicitado exige consentimiento previo expreso o relación
 *   contractual previa; no existe la vía "corporate subscriber" británica y los
 *   autónomos son personas físicas a efectos de RGPD. ES queda BLOQUEADO por
 *   defecto y, al habilitarlo con EMAIL_COMPLIANCE_ALLOW_ES=true, sigue
 *   exigiendo email publicado visiblemente. El canal por defecto en España es
 *   la llamada, no el email.
 */
export type EmailBasis =
  | "can_spam_opt_out"
  | "casl_implied_publication"
  | "pecr_corporate"
  | "lssi_published"
  | "blocked";

export interface EmailEligibility {
  allowed: boolean;
  basis: EmailBasis;
  /** Motivo mostrable en el panel cuando allowed=false. */
  reason: string | null;
}

export function gbEmailEnabled(): boolean {
  return process.env.EMAIL_COMPLIANCE_ALLOW_GB === "true";
}

export function esEmailEnabled(): boolean {
  return process.env.EMAIL_COMPLIANCE_ALLOW_ES === "true";
}

export function emailEligibility(lead: {
  country: SupportedCountry | string | null | undefined;
  emailSourceUrl: string | null | undefined;
}): EmailEligibility {
  const country = (lead.country ?? "US").toUpperCase();
  const published = Boolean(lead.emailSourceUrl?.trim());

  if (country === "US") {
    return { allowed: true, basis: "can_spam_opt_out", reason: null };
  }
  if (country === "CA") {
    return published
      ? { allowed: true, basis: "casl_implied_publication", reason: null }
      : {
          allowed: false,
          basis: "blocked",
          reason: "CASL: sin evidencia de publicación visible (email_source_url)",
        };
  }
  if (country === "GB") {
    if (!gbEmailEnabled()) {
      return {
        allowed: false,
        basis: "blocked",
        reason: "PECR: exportación GB deshabilitada (EMAIL_COMPLIANCE_ALLOW_GB)",
      };
    }
    return published
      ? { allowed: true, basis: "pecr_corporate", reason: null }
      : { allowed: false, basis: "blocked", reason: "PECR: sin evidencia de publicación visible" };
  }
  if (country === "ES") {
    if (!esEmailEnabled()) {
      return {
        allowed: false,
        basis: "blocked",
        reason: "LSSI art. 21: exportación ES deshabilitada (EMAIL_COMPLIANCE_ALLOW_ES)",
      };
    }
    return published
      ? { allowed: true, basis: "lssi_published", reason: null }
      : { allowed: false, basis: "blocked", reason: "LSSI art. 21: sin evidencia de publicación visible" };
  }
  return { allowed: false, basis: "blocked", reason: `País sin marco de email definido: ${country}` };
}

/**
 * Misma regla, como fragmento SQL parametrizable para las consultas de
 * export y del panel. Mantener alineado con emailEligibility(): si cambia
 * una, cambia la otra (hay un test que compara ambas).
 */
export function emailEligibilitySql(alias = "l"): string {
  const gb = gbEmailEnabled() ? "TRUE" : "FALSE";
  const es = esEmailEnabled() ? "TRUE" : "FALSE";
  return `(
    COALESCE(${alias}.country, 'US') = 'US'
    OR (COALESCE(${alias}.country, 'US') = 'CA' AND NULLIF(TRIM(${alias}.email_source_url), '') IS NOT NULL)
    OR (COALESCE(${alias}.country, 'US') = 'GB' AND ${gb} AND NULLIF(TRIM(${alias}.email_source_url), '') IS NOT NULL)
    OR (COALESCE(${alias}.country, 'US') = 'ES' AND ${es} AND NULLIF(TRIM(${alias}.email_source_url), '') IS NOT NULL)
  )`;
}
