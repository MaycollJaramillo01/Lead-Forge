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
  painScore: number;
  recommendedService: string | null;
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
           l.pain_score,
           l.recommended_service
    FROM leads l
    WHERE NULLIF(TRIM(l.email), '') IS NOT NULL
      AND (l.synced_to_smartlead = false OR l.synced_to_smartlead IS NULL)
    ORDER BY l.created_at ASC, l.id ASC
    LIMIT ${safeLimit}
  `;

  return (rows as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    email: String(row.email),
    ownerName: row.owner_name ? String(row.owner_name) : null,
    companyName: row.company_name ? String(row.company_name) : null,
    website: row.website ? String(row.website) : null,
    painScore: Number(row.pain_score ?? 0),
    recommendedService: row.recommended_service
      ? String(row.recommended_service)
      : null,
  }));
}

export async function markSmartleadSynced(ids: string[]): Promise<number> {
  if (!ids.length) return 0;
  const sql = getSql();
  const updated = await sql`
    UPDATE leads
    SET synced_to_smartlead = true,
        smartlead_synced_at = NOW(),
        updated_at = NOW()
    WHERE id = ANY(${ids}::bigint[])
      AND (synced_to_smartlead = false OR synced_to_smartlead IS NULL)
    RETURNING id
  `;
  return (updated as Array<Record<string, unknown>>).length;
}

export async function runSmartleadSyncBatch(input: {
  campaignId: string;
  limit: number;
}): Promise<SmartleadBatchSummary> {
  const pending = await findSmartleadPendingLeads(input.limit);
  const leads: SmartleadLeadInput[] = pending.map((lead) => ({
    id: lead.id,
    email: lead.email,
    ownerName: lead.ownerName,
    companyName: lead.companyName,
    website: lead.website,
    painScore: lead.painScore,
    recommendedService: lead.recommendedService,
  }));

  const syncResult = await pushLeadsToSmartlead({
    campaignId: input.campaignId,
    leads,
  });

  let processed = 0;
  if (syncResult.ok && syncResult.processedIds.length) {
    processed = await markSmartleadSynced(syncResult.processedIds);
  }

  return {
    selected: pending.length,
    processed,
    status: syncResult.status,
    syncResult,
  };
}
