import { getSql } from "@/lib/db";
import { enrichLeadById } from "@/lib/lead-enrichment";

function boundedEnv(name: string, fallback: number, min: number, max: number) {
  const value = Number(process.env[name] ?? fallback);
  return Number.isFinite(value)
    ? Math.max(min, Math.min(max, Math.trunc(value)))
    : fallback;
}

export const SMARTLEAD_READY_TARGET = boundedEnv(
  "SMARTLEAD_READY_TARGET",
  500,
  50,
  2_000,
);

export const SMARTLEAD_AUTO_ENRICH_BATCH_SIZE = boundedEnv(
  "SMARTLEAD_AUTO_ENRICH_BATCH_SIZE",
  20,
  1,
  50,
);

export const SMARTLEAD_AUTO_ENRICH_CRON = "*/10 * * * *";
export const SMARTLEAD_AUTO_ENRICH_INTERVAL_MINUTES = 10;
export const SMARTLEAD_AUTO_ENRICH_CHUNK_SIZE = 2;

export interface SmartleadAutomaticEnrichmentResult {
  processed: number;
  failed: number;
  errors: Array<{ id: string; error: string }>;
}

/**
 * Subcuentas con Smartlead contratado. El cron recorre solo estas: las
 * integraciones externas se activan por cliente, no para todo el inventario.
 */
export async function findSmartleadWorkspaces(): Promise<Array<{ id: string; name: string }>> {
  const sql = getSql();
  const rows = await sql`
    SELECT id::text AS id, name FROM workspaces
    WHERE smartlead_enabled = true ORDER BY name
  `;
  return (rows as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    name: String(row.name),
  }));
}

export async function countSmartleadReadyLeads(workspaceId: string): Promise<number> {
  const sql = getSql();
  const rows = await sql`
    SELECT COUNT(*)::int AS count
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
  return Number((rows as Array<Record<string, unknown>>)[0]?.count ?? 0);
}

export async function findSmartleadEnrichmentCandidates(
  limit: number,
  workspaceId: string,
): Promise<string[]> {
  const safeLimit = Math.max(1, Math.min(50, Math.trunc(limit)));
  const sql = getSql();
  const rows = await sql`
    SELECT l.id::text AS id
    FROM leads l
    WHERE l.workspace_id = ${workspaceId}
      AND COALESCE(l.synced_to_smartlead, false) = false
      AND NULLIF(TRIM(l.website), '') IS NOT NULL
      AND (
        l.enrichment_status IS DISTINCT FROM 'completed'
        OR l.enriched_at IS NULL
        OR l.enriched_at < NOW() - INTERVAL '7 days'
      )
      AND (
        l.enrichment_status IS DISTINCT FROM 'processing'
        OR l.updated_at < NOW() - INTERVAL '20 minutes'
      )
      AND (
        l.enrichment_status IS DISTINCT FROM 'failed'
        OR l.updated_at < NOW() - INTERVAL '6 hours'
      )
    ORDER BY
      CASE WHEN l.enrichment_status = 'failed' THEN 1 ELSE 0 END,
      l.opportunity_score DESC NULLS LAST,
      l.created_at ASC,
      l.id ASC
    LIMIT ${safeLimit}
  `;
  return (rows as Array<Record<string, unknown>>).map((row) => String(row.id));
}

export async function enrichSmartleadReadinessChunk(
  leadIds: string[],
  workspaceId: string,
): Promise<SmartleadAutomaticEnrichmentResult> {
  const settled = await Promise.allSettled(
    leadIds.map((leadId) => enrichLeadById(leadId, false, workspaceId)),
  );
  const errors: SmartleadAutomaticEnrichmentResult["errors"] = [];
  let processed = 0;

  settled.forEach((result, index) => {
    if (result.status === "fulfilled") {
      processed += 1;
      return;
    }
    errors.push({
      id: leadIds[index]!,
      error: result.reason instanceof Error
        ? result.reason.message.slice(0, 500)
        : "No se pudo enriquecer el lead automáticamente",
    });
  });

  return { processed, failed: errors.length, errors };
}
