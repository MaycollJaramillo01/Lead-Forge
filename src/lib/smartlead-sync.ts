import { getSql } from "@/lib/db";
import { enrichLeadById, type EnrichedLead } from "@/lib/lead-enrichment";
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

// Two leads per step keeps PageSpeed/Hunter work inside the serverless timeout
// while still allowing both leads to use the external providers concurrently.
export const SMARTLEAD_ENRICHMENT_CHUNK_SIZE = 2;

export async function findSmartleadPendingLeads(limit: number): Promise<PendingSmartleadLead[]> {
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
           CASE
             WHEN COALESCE(l.pain_score, 0) > 0 THEN l.pain_score
             ELSE COALESCE(l.opportunity_score, 0)
           END AS pain_score,
           COALESCE(
             NULLIF(TRIM(l.recommended_service), ''),
             NULLIF(TRIM(l.score_breakdown->>'recommended_service'), ''),
             'Auditoría digital gratuita'
           ) AS recommended_service,
           COALESCE(l.synced_to_smartlead, false) AS already_synced
    FROM leads l
    WHERE (
        COALESCE(
          NULLIF(TRIM(l.owner_email), ''),
          NULLIF(TRIM(l.email), '')
        ) IS NOT NULL
        OR (
          NULLIF(TRIM(l.website), '') IS NOT NULL
          AND (
            l.enrichment_status IS DISTINCT FROM 'completed'
            OR l.enriched_at IS NULL
            OR l.enriched_at < NOW() - INTERVAL '7 days'
          )
        )
      )
      AND (
        l.synced_to_smartlead = false
        OR l.synced_to_smartlead IS NULL
        OR COALESCE(l.pain_score, 0) = 0
        OR NULLIF(TRIM(l.recommended_service), '') IS NULL
      )
    ORDER BY l.created_at ASC, l.id ASC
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

export async function countSmartleadPending(): Promise<number> {
  const sql = getSql();
  const rows = await sql`
    SELECT COUNT(*)::int AS c
    FROM leads l
    WHERE (
        COALESCE(
          NULLIF(TRIM(l.owner_email), ''),
          NULLIF(TRIM(l.email), '')
        ) IS NOT NULL
        OR (
          NULLIF(TRIM(l.website), '') IS NOT NULL
          AND (
            l.enrichment_status IS DISTINCT FROM 'completed'
            OR l.enriched_at IS NULL
            OR l.enriched_at < NOW() - INTERVAL '7 days'
          )
        )
      )
      AND (
        l.synced_to_smartlead = false
        OR l.synced_to_smartlead IS NULL
        OR COALESCE(l.pain_score, 0) = 0
        OR NULLIF(TRIM(l.recommended_service), '') IS NULL
      )
  `;
  return Number((rows as Array<Record<string, unknown>>)[0]?.c ?? 0);
}

export async function markSmartleadSynced(ids: string[]): Promise<number> {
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
    RETURNING id
  `;
  return (updated as Array<Record<string, unknown>>).length;
}

function mergeEnrichedLead(
  lead: PendingSmartleadLead,
  enriched: EnrichedLead,
): PendingSmartleadLead {
  return {
    ...lead,
    email: enriched.owner_email?.trim() || lead.email,
    ownerName: enriched.owner_name?.trim() || lead.ownerName,
    website: enriched.website?.trim() || lead.website,
    linkedin: enriched.social_profiles.linkedin?.trim() || lead.linkedin,
    painScore: enriched.pain_score,
    recommendedService: enriched.recommended_service,
  };
}

export async function enrichSmartleadLeads(
  leads: PendingSmartleadLead[],
): Promise<SmartleadEnrichmentResult> {
  const enrichedLeads: PendingSmartleadLead[] = [];
  const failures: SmartleadEnrichmentFailure[] = [];

  for (let index = 0; index < leads.length; index += SMARTLEAD_ENRICHMENT_CHUNK_SIZE) {
    const chunk = leads.slice(index, index + SMARTLEAD_ENRICHMENT_CHUNK_SIZE);
    const settled = await Promise.allSettled(
      chunk.map((lead) => enrichLeadById(lead.id, false)),
    );
    settled.forEach((result, offset) => {
      const lead = chunk[offset]!;
      if (result.status === "fulfilled") {
        const enrichedLead = mergeEnrichedLead(lead, result.value);
        if (!enrichedLead.email.trim()) {
          failures.push({
            id: lead.id,
            error: "El enriquecimiento no encontró un email utilizable",
          });
          return;
        }
        enrichedLeads.push(enrichedLead);
        return;
      }
      failures.push({
        id: lead.id,
        error: result.reason instanceof Error
          ? result.reason.message.slice(0, 500)
          : "No se pudo enriquecer el lead",
      });
    });
  }

  return { leads: enrichedLeads, failures };
}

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
    ? await markSmartleadSynced(syncResult.processedIds)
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
  limit: number;
}): Promise<SmartleadBatchSummary> {
  const pending = await findSmartleadPendingLeads(input.limit);
  const enrichment = await enrichSmartleadLeads(pending);
  return syncEnrichedSmartleadLeads({
    campaignId: input.campaignId,
    selected: pending.length,
    leads: enrichment.leads,
    enrichmentErrors: enrichment.failures,
  });
}
