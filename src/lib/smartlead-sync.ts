import { getSql } from "@/lib/db";
import {
  pushLeadsToSmartlead,
  type SmartleadLeadInput,
  type SmartleadSyncResult,
} from "@/lib/smartlead";

export interface PendingSmartleadLead {
  id: string;
  email: string;
  ownerName: string | null;
  companyName: string | null;
  website: string | null;
  phone: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
  country: string | null;
  linkedin: string | null;
  painScore: number;
  recommendedService: string | null;
}

export interface SmartleadBatchSummary {
  selected: number;
  enriched: number;
  enrichmentFailed: number;
  enrichmentErrors: SmartleadEnrichmentFailure[];
  processed: number;
  status: number;
  syncResult: SmartleadSyncResult;
}

export interface SmartleadEnrichmentFailure {
  id: string;
  error: string;
}

export interface SmartleadEnrichmentResult {
  leads: PendingSmartleadLead[];
  failures: SmartleadEnrichmentFailure[];
}

/**
 * "Listo para Smartlead" NO es lo mismo que "listo para el CSV de email".
 * Smartlead acepta cualquier buzón que no esté marcado `invalid`; el export CSV
 * (src/app/api/leads/export/route.ts) exige `email_verification_status =
 * 'verified'` y además base legal por país (CASL/PECR). Es deliberado —
 * Smartlead hace su propia validación al importar— pero significa que un lead
 * puede salir por un canal y no por el otro. Si cambiás uno, decidí a
 * conciencia si el otro también cambia.
 *
 * DEUDA CONOCIDA: este predicado está copiado en 5 queries (acá,
 * countSmartleadPending, readQueueState, getSmartleadDashboard y
 * countSmartleadReadyLeads). Deberían salir de una vista
 * `smartlead_lead_readiness`; se dejó pendiente porque reescribir las 5 sin
 * poder correr la suite de tests es más riesgo que beneficio.
 */
export async function findSmartleadPendingLeads(
  limit: number,
  workspaceId: string,
): Promise<PendingSmartleadLead[]> {
  const safeLimit = Math.max(1, Math.min(1000, Math.trunc(limit)));
  const sql = getSql();
  const rows = await sql`
    SELECT l.id::text AS id,
           COALESCE(
             NULLIF(TRIM(l.owner_email), ''),
             NULLIF(TRIM(l.email), ''),
             ''
           ) AS email,
           l.owner_name,
           l.name AS company_name,
           l.website,
           COALESCE(l.phone_e164, l.phone) AS phone,
           l.city,
           l.region,
           l.postal_code,
           l.country,
           l.social_profiles->>'linkedin' AS linkedin,
           l.pain_score,
           l.recommended_service
    FROM leads l
    WHERE l.workspace_id = ${workspaceId}
      AND COALESCE(l.synced_to_smartlead, false) = false
      AND l.enrichment_status = 'completed'
      AND l.enriched_at >= NOW() - INTERVAL '7 days'
      AND COALESCE(l.email_verification_status, 'unverified') <> 'invalid'
      AND COALESCE(
            NULLIF(TRIM(l.owner_email), ''),
            NULLIF(TRIM(l.email), '')
          ) IS NOT NULL
      AND COALESCE(l.pain_score, 0) > 0
      AND NULLIF(TRIM(l.recommended_service), '') IS NOT NULL
    ORDER BY l.enriched_at ASC, l.created_at ASC, l.id ASC
    LIMIT ${safeLimit}
  `;

  return (rows as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    email: String(row.email),
    ownerName: row.owner_name ? String(row.owner_name) : null,
    companyName: row.company_name ? String(row.company_name) : null,
    website: row.website ? String(row.website) : null,
    phone: row.phone ? String(row.phone) : null,
    city: row.city ? String(row.city) : null,
    region: row.region ? String(row.region) : null,
    postalCode: row.postal_code ? String(row.postal_code) : null,
    country: row.country ? String(row.country) : null,
    linkedin: row.linkedin ? String(row.linkedin) : null,
    painScore: Number(row.pain_score ?? 0),
    recommendedService: row.recommended_service
      ? String(row.recommended_service)
      : null,
  }));
}

export async function countSmartleadPending(workspaceId: string): Promise<number> {
  const sql = getSql();
  const rows = await sql`
    SELECT COUNT(*)::int AS c
    FROM leads l
    WHERE l.workspace_id = ${workspaceId}
      AND COALESCE(l.synced_to_smartlead, false) = false
      AND l.enrichment_status = 'completed'
      AND l.enriched_at >= NOW() - INTERVAL '7 days'
      AND COALESCE(l.email_verification_status, 'unverified') <> 'invalid'
      AND COALESCE(
            NULLIF(TRIM(l.owner_email), ''),
            NULLIF(TRIM(l.email), '')
          ) IS NOT NULL
      AND COALESCE(l.pain_score, 0) > 0
      AND NULLIF(TRIM(l.recommended_service), '') IS NOT NULL
  `;
  return Number((rows as Array<Record<string, unknown>>)[0]?.c ?? 0);
}

/**
 * Marca como enviados SOLO los ids que Smartlead confirmó. No toca ningún otro
 * campo: antes reescribía pain_score y recommended_service acá, lógica de
 * negocio inalcanzable (la query de pendientes ya exige ambos) escondida dentro
 * de una escritura crítica.
 */
export async function markSmartleadSynced(ids: string[], workspaceId: string): Promise<number> {
  if (!ids.length) return 0;
  const sql = getSql();
  const updated = await sql`
    UPDATE leads
    SET synced_to_smartlead = true,
        smartlead_synced_at = NOW(),
        updated_at = NOW()
    WHERE id = ANY(${ids}::bigint[])
      AND workspace_id = ${workspaceId}
    RETURNING id
  `;
  return (updated as Array<Record<string, unknown>>).length;
}

export async function validateSmartleadReadyLeads(
  leads: PendingSmartleadLead[],
): Promise<SmartleadEnrichmentResult> {
  const preparedLeads: PendingSmartleadLead[] = [];
  const failures: SmartleadEnrichmentFailure[] = [];

  for (const lead of leads) {
    if (!lead.email.trim()) {
      failures.push({
        id: lead.id,
        error: "El lead scrapeado no tiene un email utilizable",
      });
      continue;
    }
    preparedLeads.push(lead);
  }

  return { leads: preparedLeads, failures };
}

// Kept as a compatibility alias for callers that still use the old name. It
// performs validation only and never invokes an enrichment provider.
export const enrichSmartleadLeads = validateSmartleadReadyLeads;

function mapSmartleadLead(lead: PendingSmartleadLead): SmartleadLeadInput {
  return {
    id: lead.id,
    email: lead.email,
    ownerName: lead.ownerName,
    companyName: lead.companyName,
    website: lead.website,
    phone: lead.phone,
    city: lead.city,
    region: lead.region,
    postalCode: lead.postalCode,
    country: lead.country,
    linkedin: lead.linkedin,
    painScore: lead.painScore,
    recommendedService: lead.recommendedService,
  };
}

export async function syncEnrichedSmartleadLeads(input: {
  campaignId: string;
  workspaceId: string;
  selected: number;
  leads: PendingSmartleadLead[];
  enrichmentErrors?: SmartleadEnrichmentFailure[];
}): Promise<SmartleadBatchSummary> {
  const enrichmentErrors = input.enrichmentErrors ?? [];

  if (!input.leads.length) {
    const syncResult: SmartleadSyncResult = input.selected === 0
      ? await pushLeadsToSmartlead({ campaignId: input.campaignId, leads: [] })
      : {
          ok: false,
          status: 422,
          processedIds: [],
          error: "No leads passed enrichment; nothing was exported to Smartlead",
          response: { enrichmentErrors },
        };
    return {
      selected: input.selected,
      enriched: 0,
      enrichmentFailed: enrichmentErrors.length,
      enrichmentErrors,
      processed: 0,
      status: syncResult.status,
      syncResult,
    };
  }

  const syncResult = await pushLeadsToSmartlead({
    campaignId: input.campaignId,
    leads: input.leads.map(mapSmartleadLead),
  });

  // processedIds puede venir parcial: un 200 con rechazos por lead confirma
  // unos sí y otros no. Solo se marcan los confirmados; el resto vuelve a caer
  // en la cola de pendientes del próximo run.
  const processed = syncResult.processedIds.length
    ? await markSmartleadSynced(syncResult.processedIds, input.workspaceId)
    : 0;

  return {
    selected: input.selected,
    enriched: input.leads.length,
    enrichmentFailed: enrichmentErrors.length,
    enrichmentErrors,
    processed,
    status: syncResult.status,
    syncResult,
  };
}

export async function runSmartleadSyncBatch(input: {
  campaignId: string;
  workspaceId: string;
  limit: number;
}): Promise<SmartleadBatchSummary> {
  const pending = await findSmartleadPendingLeads(input.limit, input.workspaceId);
  const enrichment = await validateSmartleadReadyLeads(pending);
  return syncEnrichedSmartleadLeads({
    campaignId: input.campaignId,
    workspaceId: input.workspaceId,
    selected: pending.length,
    leads: enrichment.leads,
    enrichmentErrors: enrichment.failures,
  });
}
