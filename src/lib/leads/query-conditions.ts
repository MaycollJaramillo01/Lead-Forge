import { leadLanguageConditionSql, type LeadLanguageFilter } from "./language";

export interface LeadQueryConditions {
  conditions: string[];
  values: unknown[];
  index: number;
  taskJoin: string;
  nameSelect: string;
  phoneSelect: string;
  sourceSelect: string;
  createdAtSelect: string;
}

export interface BuildConditionsInput {
  state?: string;
  zip?: string;
  industry?: string;
  category?: string;
  location?: string;
  source?: string;
  priority?: string[];
  minScore?: number;
  minPainScore?: number;
  maxPainScore?: number;
  hasWebsite?: boolean | null;
  hasSsl?: boolean;
  maxPageSpeed?: number;
  enrichmentStatus?: string;
  emailVerificationStatus?: string;
  dncStatus?: string;
  outreachStatus?: string;
  channel?: string;
  service?: string;
  task?: string;
  format?: string;
  language?: LeadLanguageFilter;
  workspaceId?: string;
}

export function buildLeadsQueryConditions(
  input: BuildConditionsInput,
  initialIndex = 1,
): LeadQueryConditions {
  const conditions = ["LOWER(COALESCE(l.source, '')) <> 'yelp'"];
  const values: unknown[] = [];
  let index = initialIndex;

  // Multi-tenant isolation: scope every leads query to the active workspace.
  // We push first so subsequent positional params keep their expected index.
  if (input.workspaceId) {
    conditions.push(`l.workspace_id = $${index++}`);
    values.push(input.workspaceId);
  }
  let taskJoin = "";
  let nameSelect = "l.name";
  let phoneSelect = "l.phone";
  let sourceSelect = "l.source";
  let createdAtSelect = "l.created_at";

  if (input.state) { conditions.push(`l.region = $${index++}`); values.push(input.state); }
  if (input.zip) { conditions.push(`l.postal_code = $${index++}`); values.push(input.zip); }
  if (input.industry) { conditions.push(`l.keyword = $${index++}`); values.push(input.industry); }
  if (input.category) { conditions.push(`l.category ILIKE $${index++}`); values.push(`%${input.category}%`); }
  if (input.location) {
    conditions.push(`CONCAT_WS(' ', l.city, l.region, l.postal_code, l.location) ILIKE $${index++}`);
    values.push(`%${input.location}%`);
  }
  if (input.source) { conditions.push(`l.source = $${index++}`); values.push(input.source); }
  if (input.language === "es" || input.language === "en") {
    conditions.push(leadLanguageConditionSql(input.language));
  }
  if (input.priority?.length) {
    const enrichmentPriorities = input.priority.filter((v) => ["critical", "high", "medium", "low"].includes(v));
    const legacyPriorities = input.priority.filter((v) => ["hot", "warm", "cold"].includes(v));
    const parts: string[] = [];
    if (enrichmentPriorities.length) { parts.push(`l.priority = ANY($${index++}::text[])`); values.push(enrichmentPriorities); }
    if (legacyPriorities.length) { parts.push(`l.opportunity_band = ANY($${index++}::text[])`); values.push(legacyPriorities); }
    conditions.push(`(${parts.join(" OR ")})`);
  }
  if (input.minScore != null) { conditions.push(`l.opportunity_score >= $${index++}`); values.push(input.minScore); }
  if (input.minPainScore != null) { conditions.push(`l.pain_score >= $${index++}`); values.push(input.minPainScore); }
  if (input.maxPainScore != null) { conditions.push(`l.pain_score <= $${index++}`); values.push(input.maxPainScore); }
  if (input.hasWebsite != null) conditions.push(input.hasWebsite ? `NULLIF(l.website, '') IS NOT NULL` : `NULLIF(l.website, '') IS NULL`);
  if (input.hasSsl != null) { conditions.push(`l.has_ssl = $${index++}`); values.push(input.hasSsl); }
  if (input.maxPageSpeed != null) { conditions.push(`l.page_speed_score <= $${index++}`); values.push(input.maxPageSpeed); }
  if (input.enrichmentStatus) { conditions.push(`l.enrichment_status = $${index++}`); values.push(input.enrichmentStatus); }
  if (input.emailVerificationStatus) { conditions.push(`l.email_verification_status = $${index++}`); values.push(input.emailVerificationStatus); }
  if (input.dncStatus) { conditions.push(`l.dnc_status = $${index++}`); values.push(input.dncStatus); }
  if (input.outreachStatus) { conditions.push(`l.outreach_status = $${index++}`); values.push(input.outreachStatus); }
  const emailReady = `(NULLIF(COALESCE(l.owner_email, l.email), '') IS NOT NULL AND l.email_verification_status = 'verified')`;
  const callContactable = `(l.phone_e164 ~ '^\\+[1-9][0-9]{7,14}$')`;
  if (input.channel === "email") conditions.push(`(${emailReady} AND NOT ${callContactable})`);
  if (input.channel === "call") conditions.push(`(${callContactable} AND NOT ${emailReady})`);
  if (input.channel === "both") conditions.push(`(${emailReady} AND ${callContactable})`);
  if (input.channel === "none") conditions.push(`(NOT ${emailReady} AND NOT ${callContactable})`);
  if (input.service) {
    conditions.push(`(l.recommended_service = $${index} OR l.score_breakdown->>'recommended_service' = $${index++})`);
    values.push(input.service);
  }
  if (input.task) {
    taskJoin = `JOIN task_leads selected_tl ON selected_tl.lead_id = l.id AND selected_tl.task_id = $${index++}`;
    values.push(input.task);
    nameSelect = "selected_tl.business_name_snapshot";
    phoneSelect = "selected_tl.phone_snapshot";
    sourceSelect = "COALESCE(selected_tl.source_snapshot, l.source)";
    createdAtSelect = "selected_tl.captured_at";
  }

  return { conditions, values, index, taskJoin, nameSelect, phoneSelect, sourceSelect, createdAtSelect };
}
