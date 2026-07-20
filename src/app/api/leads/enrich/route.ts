import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { enrichLeadById, type EnrichedLead } from "@/lib/lead-enrichment";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

const bodySchema = z.union([
  z.array(z.coerce.string().regex(/^\d+$/)).min(1).max(20),
  z.object({
    leadIds: z.array(z.coerce.string().regex(/^\d+$/)).min(1).max(20),
    force: z.boolean().optional().default(false),
  }),
]);

export async function POST(request: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const leadId = new URL(request.url).searchParams.get("leadId");
  let leadIds: string[];
  let force = false;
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
    leadIds = Array.isArray(parsed.data) ? parsed.data : parsed.data.leadIds;
    force = Array.isArray(parsed.data) ? false : parsed.data.force;
  }

  const uniqueIds = [...new Set(leadIds)];
  const leads: EnrichedLead[] = [];
  const failures: Array<{ id: string; error: string }> = [];

  // Small chunks protect external quotas while allSettled isolates per-lead failures.
  for (let index = 0; index < uniqueIds.length; index += 2) {
    const chunk = uniqueIds.slice(index, index + 2);
    const settled = await Promise.allSettled(chunk.map((id) => enrichLeadById(id, force)));
    settled.forEach((result, offset) => {
      const id = chunk[offset];
      if (result.status === "fulfilled") leads.push(result.value);
      else failures.push({ id, error: result.reason instanceof Error ? result.reason.message : "No se pudo enriquecer" });
    });
  }

  return NextResponse.json(
    { enriched: leads.length, failed: failures.length, leads, failures },
    { headers: { "Cache-Control": "private, no-store, max-age=0" } },
  );
}
