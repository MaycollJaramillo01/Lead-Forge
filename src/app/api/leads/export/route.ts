import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import {
  classifyChannel,
  resolveLeadTimeZone,
} from "@/lib/outreach/channel";
import { emailEligibilitySql } from "@/lib/outreach/emailCompliance";
import { leadsQuerySchema } from "@/lib/validation";
import { buildCsv } from "@/lib/outreach/csv";
import { recordSecurityEvent } from "@/lib/security/audit-log";
import { requireApprovedSession } from "@/lib/security/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

type ExportRow = Record<string, unknown>;
type ExportFormat = "all" | "email" | "call" | "dnc";
type PreparedExportRow = ExportRow &
  ReturnType<typeof classifyChannel> & { timeZone: string | null };

function names(fullName: unknown): { firstName: string; lastName: string } {
  const parts = String(fullName ?? "").trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] ?? "",
    lastName: parts.slice(1).join(" "),
  };
}

function enrichForExport(row: ExportRow): PreparedExportRow {
  const channel = classifyChannel({
    email: row.email ? String(row.email) : null,
    ownerEmail: row.owner_email ? String(row.owner_email) : null,
    ownerPosition: row.owner_position ? String(row.owner_position) : null,
    emailVerificationStatus: row.email_verification_status
      ? String(row.email_verification_status)
      : null,
    phone: row.phone ? String(row.phone) : null,
    phoneE164: row.phone_e164 ? String(row.phone_e164) : null,
    country: row.country ? String(row.country) : null,
  });
  const timeZone =
    (row.phone_timezone ? String(row.phone_timezone) : null) ||
    resolveLeadTimeZone(
      row.country ? String(row.country) : null,
      row.region ? String(row.region) : null,
      row.latitude == null ? null : Number(row.latitude),
      row.longitude == null ? null : Number(row.longitude),
      row.city ? String(row.city) : null,
    );
  return { ...row, ...channel, timeZone };
}

function preferredRows(
  rows: ExportRow[],
  format: ExportFormat,
): PreparedExportRow[] {
  return rows
    .map(enrichForExport)
    .filter((row) => {
      if (format === "email") {
        return row.emailReady && row.preferredChannel === "email";
      }
      if (format === "call") {
        return (
          row.callContactable &&
          row.preferredChannel === "call" &&
          row.dnc_status === "clear" &&
          Boolean(row.timeZone)
        );
      }
      if (format === "dnc") return row.callContactable;
      return true;
    });
}

function rowsForCsv(
  rows: ReturnType<typeof preferredRows>,
  format: ExportFormat,
  batchId: string | null,
): { columns: string[]; values: unknown[][] } {
  if (format === "email") {
    const columns = [
      "email",
      "first_name",
      "last_name",
      "company_name",
      "job_title",
      "website",
      "phone",
      "city",
      "state",
      "country",
      "lead_id",
      "channel_segment",
      "preferred_channel",
      "opportunity_score",
      "pain_score",
      "pain_signals",
      "recommended_service",
      "email_verification_status",
      "email_verification_source",
      "outreach_batch_id",
    ];
    return {
      columns,
      values: rows.map((row) => {
        const owner = names(row.owner_name);
        return [
          row.email,
          owner.firstName,
          owner.lastName,
          row.name,
          row.owner_position,
          row.website,
          row.phoneE164,
          row.city,
          row.region,
          row.country,
          row.id,
          row.segment,
          row.preferredChannel,
          row.opportunity_score,
          row.pain_score,
          row.pain_signals,
          row.recommended_service,
          row.email_verification_status,
          row.email_verification_source,
          batchId,
        ];
      }),
    };
  }

  if (format === "call" || format === "dnc") {
    const columns = [
      "phone",
      "company_name",
      "contact_name",
      "job_title",
      "website",
      "city",
      "state",
      "country",
      "time_zone",
      "lead_id",
      "channel_segment",
      "preferred_channel",
      "dnc_status",
      "dnc_checked_at",
      "dnc_source",
      "opportunity_score",
      "pain_score",
      "page_speed_issues",
      "has_ssl",
      "recommended_service",
      "outreach_batch_id",
    ];
    return {
      columns,
      values: rows.map((row) => [
        row.phoneE164,
        row.name,
        row.owner_name,
        row.owner_position,
        row.website,
        row.city,
        row.region,
        row.country,
        row.timeZone,
        row.id,
        row.segment,
        row.preferredChannel,
        row.dnc_status,
        row.dnc_checked_at,
        row.dnc_source,
        row.opportunity_score,
        row.pain_score,
        row.page_speed_issues,
        row.has_ssl,
        row.recommended_service,
        batchId,
      ]),
    };
  }

  const columns = [
    "lead_id",
    "company_name",
    "category",
    "city",
    "state",
    "postal_code",
    "country",
    "phone",
    "email",
    "contact_name",
    "job_title",
    "website",
    "channel_segment",
    "preferred_channel",
    "email_verification_status",
    "dnc_status",
    "opportunity_score",
    "pain_score",
    "priority",
    "pain_signals",
    "page_speed_score",
    "page_speed_issues",
    "has_ssl",
    "recommended_service",
    "outreach_status",
    "created_at",
  ];
  return {
    columns,
    values: rows.map((row) => [
      row.id,
      row.name,
      row.category,
      row.city,
      row.region,
      row.postal_code,
      row.country,
      row.phoneE164,
      row.email,
      row.owner_name,
      row.owner_position,
      row.website,
      row.segment,
      row.preferredChannel,
      row.email_verification_status,
      row.dnc_status,
      row.opportunity_score,
      row.pain_score,
      row.priority,
      row.pain_signals,
      row.page_speed_score,
      row.page_speed_issues,
      row.has_ssl,
      row.recommended_service,
      row.outreach_status,
      row.created_at,
    ]),
  };
}

async function exportLeads(req: Request, allowReservation: boolean) {
  const startedAt = performance.now();
  const session = await requireApprovedSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const searchParams = new URL(req.url).searchParams;
  const raw = Object.fromEntries(searchParams);
  const repeatedPriorities = searchParams.getAll("priority");
  if (repeatedPriorities.length) raw.priority = repeatedPriorities.join(",");
  const parsed = leadsQuerySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const query = parsed.data;
  const format = query.format;
  const shouldReserve =
    allowReservation && (query.reserve ?? (format === "email" || format === "call"));

  const conditions = ["LOWER(COALESCE(l.source, '')) <> 'yelp'"];
  const values: unknown[] = [];
  let index = 1;
  let taskJoin = "";
  let nameSelect = "l.name";
  let phoneSelect = "l.phone";

  if (query.state) { conditions.push(`l.region = $${index++}`); values.push(query.state); }
  if (query.zip) { conditions.push(`l.postal_code = $${index++}`); values.push(query.zip); }
  if (query.industry) { conditions.push(`l.keyword = $${index++}`); values.push(query.industry); }
  if (query.category) { conditions.push(`l.category ILIKE $${index++}`); values.push(`%${query.category}%`); }
  if (query.location) {
    conditions.push(`CONCAT_WS(' ', l.city, l.region, l.postal_code, l.location) ILIKE $${index++}`);
    values.push(`%${query.location}%`);
  }
  if (query.priority?.length) {
    conditions.push(`l.priority = ANY($${index++}::text[])`);
    values.push(query.priority.filter((value) => ["critical", "high", "medium", "low"].includes(value)));
  }
  if (query.minScore != null) { conditions.push(`l.opportunity_score >= $${index++}`); values.push(query.minScore); }
  if (query.minPainScore != null) { conditions.push(`l.pain_score >= $${index++}`); values.push(query.minPainScore); }
  if (query.maxPainScore != null) { conditions.push(`l.pain_score <= $${index++}`); values.push(query.maxPainScore); }
  if (query.hasWebsite != null) conditions.push(query.hasWebsite ? `NULLIF(l.website, '') IS NOT NULL` : `NULLIF(l.website, '') IS NULL`);
  if (query.hasSsl != null) { conditions.push(`l.has_ssl = $${index++}`); values.push(query.hasSsl); }
  if (query.maxPageSpeed != null) { conditions.push(`l.page_speed_score <= $${index++}`); values.push(query.maxPageSpeed); }
  if (query.service) {
    conditions.push(`(l.recommended_service = $${index} OR l.score_breakdown->>'recommended_service' = $${index++})`);
    values.push(query.service);
  }
  if (query.emailVerificationStatus) {
    conditions.push(`l.email_verification_status = $${index++}`);
    values.push(query.emailVerificationStatus);
  }
  if (query.dncStatus) {
    conditions.push(`l.dnc_status = $${index++}`);
    values.push(query.dncStatus);
  }
  if (query.outreachStatus) {
    conditions.push(`l.outreach_status = $${index++}`);
    values.push(query.outreachStatus);
  }

  const emailReady = `(NULLIF(COALESCE(l.owner_email, l.email), '') IS NOT NULL AND l.email_verification_status = 'verified')`;
  const callContactable = `(l.phone_e164 ~ '^\\+[1-9][0-9]{7,14}$')`;
  if (query.channel === "email") conditions.push(`(${emailReady} AND NOT ${callContactable})`);
  if (query.channel === "call") conditions.push(`(${callContactable} AND NOT ${emailReady})`);
  if (query.channel === "both") conditions.push(`(${emailReady} AND ${callContactable})`);
  if (query.channel === "none") conditions.push(`(NOT ${emailReady} AND NOT ${callContactable})`);

  if (format === "email" || format === "call") {
    conditions.push(`l.outreach_status = 'not_contacted'`);
  }
  if (format === "email") {
    conditions.push(emailReady);
    // Base legal por país (CASL/PECR): sin esto, exportar leads CA/GB a una
    // campaña de email expone a sanciones directas. Ver emailCompliance.ts.
    conditions.push(emailEligibilitySql("l"));
    conditions.push(`
      NOT EXISTS (
        SELECT 1 FROM contact_suppressions cs
        WHERE cs.contact_type = 'email'
          AND cs.contact_value = LOWER(COALESCE(l.owner_email, l.email))
      )
    `);
  }
  if (format === "call" || format === "dnc") {
    conditions.push(callContactable);
    conditions.push(`
      NOT EXISTS (
        SELECT 1 FROM contact_suppressions cs
        WHERE cs.contact_type = 'phone'
          AND cs.contact_value = l.phone_e164
      )
    `);
  }
  if (format === "call") conditions.push(`l.dnc_status = 'clear'`);

  if (query.task) {
    taskJoin = `JOIN task_leads selected_tl ON selected_tl.lead_id = l.id AND selected_tl.task_id = $${index++}`;
    values.push(query.task);
    nameSelect = "selected_tl.business_name_snapshot";
    phoneSelect = "selected_tl.phone_snapshot";
  }

  values.push(query.maxRows);
  const sql = getSql();
  const selected = await sql(`
    SELECT l.id::text AS id, ${nameSelect} AS name, l.category, l.city, l.region,
           l.postal_code, l.country, l.latitude, l.longitude,
           ${phoneSelect} AS phone, l.phone_e164,
           l.phone_timezone, l.email, l.owner_email, l.owner_name, l.owner_position,
           l.email_verification_status, l.email_verification_source,
           l.website, l.opportunity_score, l.pain_score, l.priority, l.pain_signals,
           l.page_speed_score, l.page_speed_issues, l.has_ssl, l.recommended_service,
           l.dnc_status, l.dnc_checked_at, l.dnc_source, l.outreach_status, l.created_at
    FROM leads l ${taskJoin}
    WHERE ${conditions.join(" AND ")}
    ORDER BY l.opportunity_score DESC, l.pain_score DESC, l.created_at ASC, l.id ASC
    LIMIT $${index}
  `, values) as ExportRow[];

  let rows = preferredRows(selected, format);
  let batchId: string | null = null;
  if (shouldReserve && (format === "email" || format === "call") && rows.length) {
    batchId = randomUUID();
    const ids = rows.map((row) => String(row.id));
    const claimed = await sql`
      UPDATE leads
      SET outreach_status = 'reserved',
          outreach_channel = ${format},
          outreach_batch_id = ${batchId},
          outreach_reserved_at = NOW(),
          updated_at = NOW()
      WHERE id = ANY(${ids}::bigint[])
        AND outreach_status = 'not_contacted'
      RETURNING id::text AS id
    `;
    const claimedIds = new Set(
      (claimed as Array<Record<string, unknown>>).map((row) => String(row.id)),
    );
    rows = rows.filter((row) => claimedIds.has(String(row.id)));
  }

  const { columns, values: csvRows } = rowsForCsv(rows, format, batchId);
  const csv = buildCsv(columns, csvRows);
  const elapsedMs = performance.now() - startedAt;
  const filename = `leadforge-${format}-${new Date().toISOString().slice(0, 10)}.csv`;
  const taskIds = query.task ? [query.task] : [];
  await sql`
    WITH purge AS (
      DELETE FROM export_history
      WHERE exported_at < NOW() - INTERVAL '365 days'
    )
    INSERT INTO export_history (user_id, task_ids, leads_count, filename)
    VALUES (${session.user!.id!}, ${taskIds}::uuid[], ${rows.length}, ${filename})
  `;
  await recordSecurityEvent({
    actorUserId: session.user!.id!,
    action: "lead_export.downloaded",
    targetType: "lead_export",
    targetId: batchId,
    metadata: {
      format,
      rows: rows.length,
      reserved: shouldReserve,
      taskId: query.task ?? null,
    },
  });

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "X-Export-Row-Count": String(rows.length),
      "X-Outreach-Batch-Id": batchId ?? "",
      "Server-Timing": `export;dur=${elapsedMs.toFixed(1)}`,
    },
  });
}

export async function GET(req: Request) {
  return exportLeads(req, false);
}

export async function POST(req: Request) {
  return exportLeads(req, true);
}
