import { NextResponse } from "next/server";
import { z } from "zod";
import { getSql } from "@/lib/db";
import { enrichLeadById, type EnrichedLead } from "@/lib/lead-enrichment";
import { getWorkspaceId } from "@/lib/security/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

const leadBodySchema = z.union([
  z.array(z.coerce.string().regex(/^\d+$/)).min(1).max(20),
  z.object({
    leadIds: z.array(z.coerce.string().regex(/^\d+$/)).min(1).max(20),
    force: z.boolean().optional().default(false),
  }),
]);

const taskBodySchema = z.object({
  taskId: z.string().uuid(),
  limit: z.coerce.number().int().min(1).max(10).optional().default(5),
  minOpportunityScore: z.coerce.number().int().min(0).max(100).optional().default(70),
  force: z.boolean().optional().default(false),
});

const bodySchema = z.union([leadBodySchema, taskBodySchema]);

export async function POST(request: Request) {
  const workspaceId = await getWorkspaceId();
  if (!workspaceId) return NextResponse.json({ error: "No workspace" }, { status: 403 });

  const leadId = new URL(request.url).searchParams.get("leadId");
  let leadIds: string[];
  let force = false;
  let selection: { taskId: string; requested: number; selected: number; minOpportunityScore: number } | undefined;
  if (leadId) {
    if (!/^\d+$/.test(leadId)) return NextResponse.json({ error: "leadId inválido" }, { status: 400 });
    leadIds = [leadId];
  } else {
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return NextResponse.json({ error: "Se requiere un cuerpo JSON" }, { status: 400 });
    }
    const parsed = bodySchema.safeParse(payload);
    if (!parsed.success) return NextResponse.json({ error: "validation", issues: parsed.error.flatten() }, { status: 400 });
    if (!Array.isArray(parsed.data) && "taskId" in parsed.data) {
      const sql = getSql();
      const candidateRows = await sql`
        SELECT l.id
        FROM task_leads tl
        JOIN leads l ON l.id = tl.lead_id
        WHERE tl.task_id = ${parsed.data.taskId}
          AND l.workspace_id = ${workspaceId}
          AND l.opportunity_score BETWEEN ${parsed.data.minOpportunityScore} AND 100
        ORDER BY
          CASE WHEN NULLIF(l.website, '') IS NOT NULL THEN 0 ELSE 1 END,
          l.opportunity_score DESC,
          l.contactability_score DESC,
          l.id DESC
        LIMIT ${parsed.data.limit}
      `;
      leadIds = (candidateRows as Array<Record<string, unknown>>).map((row) => String(row.id));
      force = parsed.data.force;
      selection = {
        taskId: parsed.data.taskId,
        requested: parsed.data.limit,
        selected: leadIds.length,
        minOpportunityScore: parsed.data.minOpportunityScore,
      };
    } else {
      leadIds = Array.isArray(parsed.data) ? parsed.data : parsed.data.leadIds;
      force = Array.isArray(parsed.data) ? false : parsed.data.force;
    }
  }

  const uniqueIds = [...new Set(leadIds)];
  const leads: EnrichedLead[] = [];
  const failures: Array<{ id: string; error: string }> = [];

  // Small chunks protect external quotas while allSettled isolates per-lead failures.
  for (let index = 0; index < uniqueIds.length; index += 2) {
    const chunk = uniqueIds.slice(index, index + 2);
    const settled = await Promise.allSettled(
      chunk.map((id) => enrichLeadById(id, force, workspaceId)),
    );
    settled.forEach((result, offset) => {
      const id = chunk[offset];
      if (result.status === "fulfilled") leads.push(result.value);
      else failures.push({ id, error: result.reason instanceof Error ? result.reason.message : "No se pudo enriquecer" });
    });
  }

  return NextResponse.json(
    { enriched: leads.length, failed: failures.length, leads, failures, selection },
    { headers: { "Cache-Control": "private, no-store, max-age=0" } },
  );
}
