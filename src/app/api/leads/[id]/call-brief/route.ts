import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getSql } from "@/lib/db";
import { generateCallBrief, type CallBriefInput } from "@/lib/outreach/call-brief";
import { NemotronBudgetError, NemotronConfigError } from "@/lib/providers/nemotron";
import { rateLimit } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Nemotron is a paid tier: cap per-user generation to protect the quota.
  const rl = await rateLimit(`call-brief:${session.user?.id ?? "anon"}`, 20, 60);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Demasiadas solicitudes. Intenta en un minuto." }, { status: 429 });
  }

  const { id } = await params;
  const sql = getSql();
  const rows = await sql`
    SELECT name, category, city, region, website,
           opportunity_score, opportunity_band, recommended_service,
           score_breakdown, pain_signals, page_speed_score, has_ssl,
           audit_data, rating, reviews_count
    FROM leads
    WHERE id = ${id}
    LIMIT 1
  `;
  const [lead] = rows as Array<Record<string, any>>;
  if (!lead) return NextResponse.json({ error: "not found" }, { status: 404 });

  const auditData =
    lead.audit_data && typeof lead.audit_data === "object"
      ? (lead.audit_data as Record<string, any>)
      : null;
  const auditTech =
    auditData?.techStack && typeof auditData.techStack === "object"
      ? (auditData.techStack as Record<string, any>)
      : null;
  const breakdown = (lead.score_breakdown ?? {}) as Record<string, unknown>;

  const hasWebsite = Boolean(lead.website);
  const pageSpeedScore =
    lead.page_speed_score ??
    (auditData?.perfScore != null ? Math.round(Number(auditData.perfScore) * 100) : null);
  const recommendedService =
    (lead.recommended_service as string | null) ??
    (typeof breakdown.recommended_service === "string" ? (breakdown.recommended_service as string) : null);
  const extraSignals = Array.isArray(lead.pain_signals)
    ? lead.pain_signals.filter((item: unknown): item is string => typeof item === "string")
    : [];

  const input: CallBriefInput = {
    name: String(lead.name),
    category: lead.category ?? null,
    city: lead.city ?? null,
    region: lead.region ?? null,
    hasWebsite,
    website: lead.website ? String(lead.website) : null,
    pageSpeedScore: pageSpeedScore != null ? Number(pageSpeedScore) : null,
    hasSsl: lead.has_ssl ?? (auditData ? Boolean(auditData.hasHttps) : null),
    isMobileFriendly: auditData?.isMobileFriendly ?? null,
    cheapBuilder: auditTech?.cheapBuilder ?? null,
    recommendedService,
    opportunityScore: lead.opportunity_score != null ? Number(lead.opportunity_score) : null,
    opportunityBand: lead.opportunity_band ? String(lead.opportunity_band) : null,
    rating: lead.rating != null ? Number(lead.rating) : null,
    reviewsCount: lead.reviews_count != null ? Number(lead.reviews_count) : null,
    extraSignals,
  };

  try {
    const { brief, raw } = await generateCallBrief(input);
    return NextResponse.json(
      {
        brief,
        raw: brief ? null : raw,
        notice: "Guion generado con IA a partir de las señales del lead. Revísalo antes de llamar.",
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    if (error instanceof NemotronConfigError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof NemotronBudgetError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No se pudo generar el guion." },
      { status: 502 },
    );
  }
}
