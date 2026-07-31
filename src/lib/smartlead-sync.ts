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
  processed: number;
  status: number;
  syncResult: SmartleadSyncResult;
}

export async function findSmartleadPendingLeads(limit: number): Promise<PendingSmartleadLead[]> {
  const safeLimit = Math.max(1, Math.min(1000, Math.trunc(limit)));
  const sql = getSql();
  const rows = await sql`
    SELECT l.id::text AS id,
           l.email,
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
    WHERE NULLIF(TRIM(l.email), '') IS NOT NULL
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
    WHERE NULLIF(TRIM(l.email), '') IS NOT NULL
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

export async function runSmartleadSyncBatch(input: {
  campaignId: string;
  limit: number;
}): Promise<SmartleadBatchSummary> {
  const pending = await findSmartleadPendingLeads(input.limit);
  const mapLead = (lead: PendingSmartleadLead): SmartleadLeadInput => ({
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
  });

  if (!pending.length) {
    const syncResult = await pushLeadsToSmartlead({ campaignId: input.campaignId, leads: [] });
    return { selected: 0, processed: 0, status: syncResult.status, syncResult };
  }

  const newLeads = pending.filter((lead) => !lead.alreadySynced).map(mapLead);
  const repairLeads = pending.filter((lead) => lead.alreadySynced).map(mapLead);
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

  let processed = 0;
  if (syncResult.processedIds.length) {
    processed = await markSmartleadSynced(syncResult.processedIds);
  }

  return {
    selected: pending.length,
    processed,
    status: syncResult.status,
    syncResult,
  };
}
