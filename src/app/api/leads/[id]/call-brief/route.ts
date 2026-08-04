import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { generateCallBrief, type CallBriefInput } from "@/lib/outreach/call-brief";
import { NemotronBudgetError, NemotronConfigError } from "@/lib/providers/nemotron";
import { rateLimit } from "@/lib/security/rate-limit";
import { requireApprovedSession } from "@/lib/security/session";
import {
  isWithinCallingWindow,
  resolveLeadTimeZone,
  toE164,
} from "@/lib/outreach/channel";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireApprovedSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const workspaceId = session.user?.workspaceId;
  if (!workspaceId) return NextResponse.json({ error: "No workspace" }, { status: 403 });

  // Nemotron is a paid tier: cap per-user generation to protect the quota.
  const rl = await rateLimit(`call-brief:${session.user?.id ?? "anon"}`, 20, 60);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Demasiadas solicitudes. Intenta en un minuto." }, { status: 429 });
  }

  const { id } = await params;
  const sql = getSql();
  const rows = await sql`
    SELECT name, category, city, region, latitude, longitude, website,
           phone, phone_e164, phone_timezone, country, dnc_status,
           opportunity_score, opportunity_band, recommended_service,
           score_breakdown, pain_score, pain_signals, page_speed_score,
           page_speed_issues, has_ssl,
           audit_data, rating, reviews_count
    FROM leads
    WHERE id = ${id} AND workspace_id = ${workspaceId}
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
  const pageSpeedIssues = Array.isArray(lead.page_speed_issues)
    ? lead.page_speed_issues.filter((item: unknown): item is string => typeof item === "string")
    : [];
  const phoneE164 = toE164(
    lead.phone_e164 ? String(lead.phone_e164) : lead.phone ? String(lead.phone) : null,
    lead.country ? String(lead.country) : null,
  );
  const timeZone =
    (lead.phone_timezone ? String(lead.phone_timezone) : null) ||
    resolveLeadTimeZone(
      lead.country ? String(lead.country) : null,
      lead.region ? String(lead.region) : null,
      lead.latitude == null ? null : Number(lead.latitude),
      lead.longitude == null ? null : Number(lead.longitude),
      lead.city ? String(lead.city) : null,
    );
  const withinCallingWindow = isWithinCallingWindow(timeZone);
  const callReadiness = {
    phoneE164,
    timeZone,
    dncStatus: String(lead.dnc_status ?? "not_checked"),
    withinCallingWindow,
    ready:
      Boolean(phoneE164) &&
      Boolean(timeZone) &&
      lead.dnc_status === "clear" &&
      withinCallingWindow,
  };
  if (!phoneE164 || !timeZone || lead.dnc_status !== "clear") {
    return NextResponse.json(
      {
        error: "El lead no está listo para llamada: requiere teléfono E.164, zona horaria y depuración DNC en estado clear.",
        callReadiness,
      },
      { status: 409 },
    );
  }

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
    painScore: lead.pain_score != null ? Number(lead.pain_score) : null,
    pageSpeedIssues,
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
        callReadiness,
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
