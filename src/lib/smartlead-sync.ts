import { getSql } from "@/lib/db";
import {
  pushLeadsToSmartlead,
  updateExistingLeadsInSmartlead,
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
  alreadySynced: boolean;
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
           l.recommended_service,
           COALESCE(l.synced_to_smartlead, false) AS already_synced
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
    alreadySynced: Boolean(row.already_synced),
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

export async function markSmartleadSynced(ids: string[], workspaceId: string): Promise<number> {
  if (!ids.length) return 0;
  const sql = getSql();
  const updated = await sql`
    UPDATE leads
    SET synced_to_smartlead = true,
        smartlead_synced_at = NOW(),
        pain_score = CASE
          WHEN COALESCE(pain_score, 0) > 0 THEN pain_score
          ELSE COALESCE(opportunity_score, 0)
        END,
        recommended_service = COALESCE(
          NULLIF(TRIM(recommended_service), ''),
          NULLIF(TRIM(score_breakdown->>'recommended_service'), ''),
          'Auditoría digital gratuita'
        ),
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

  const newLeads = input.leads.filter((lead) => !lead.alreadySynced).map(mapSmartleadLead);
  const repairLeads = input.leads.filter((lead) => lead.alreadySynced).map(mapSmartleadLead);
  const results: SmartleadSyncResult[] = [];
  if (newLeads.length) {
    results.push(await pushLeadsToSmartlead({ campaignId: input.campaignId, leads: newLeads }));
  }
  if (repairLeads.length) {
    results.push(await updateExistingLeadsInSmartlead({
      campaignId: input.campaignId,
      leads: repairLeads,
    }));
  }

  const failed = results.find((result) => !result.ok);
  const processedIds = [...new Set(results.flatMap((result) => result.processedIds))];
  const syncResult: SmartleadSyncResult = results.length === 1
    ? results[0]!
    : failed
      ? {
          ok: false,
          status: failed.status,
          processedIds,
          error: failed.error,
          response: results.map((result) => result.response),
        }
      : {
          ok: true,
          status: results[0]?.status ?? 200,
          processedIds,
          response: results.map((result) => result.response),
        };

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
