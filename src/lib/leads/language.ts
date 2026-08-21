export type LeadLanguage = "es" | "en";
export type LeadLanguageFilter = "all" | LeadLanguage;

/**
 * Public, auditable signals that a lead serves a Spanish-speaking audience.
 *
 * New leads carry the detector result in `category`; older records may only
 * have the original OSM language tags in `source_metadata`, so both sources
 * are checked. Everything without a Spanish signal is grouped under English
 * for the two-way sales workflow requested by the product.
 */
export const SPANISH_LANGUAGE_SIGNAL_SQL = `(
  UPPER(COALESCE(l.country, '')) = 'ES'
  OR COALESCE(l.source_metadata->>'audienceLanguage', '') = 'es'
  OR COALESCE(l.category, '') ILIKE '%señal pública:%'
  OR COALESCE(l.category, '') ILIKE '%contenido público en español%'
  OR COALESCE(l.category, '') ILIKE '%nombre comercial en español:%'
  OR NULLIF(l.source_metadata->'rawTags'->>'name:es', '') IS NOT NULL
  OR NULLIF(l.source_metadata->'rawTags'->>'description:es', '') IS NOT NULL
  OR COALESCE(l.source_metadata->'rawTags'->>'language', '')
     ~* '(^|[^a-z])(es|spa|spanish|espanol|español)([^a-z]|$)'
)`;

export const LEAD_LANGUAGE_SELECT_SQL = `CASE
  WHEN ${SPANISH_LANGUAGE_SIGNAL_SQL} THEN 'es'
  ELSE 'en'
END`;

export function leadLanguageConditionSql(language: LeadLanguage): string {
  return language === "es"
    ? SPANISH_LANGUAGE_SIGNAL_SQL
    : `(NOT ${SPANISH_LANGUAGE_SIGNAL_SQL})`;
}
