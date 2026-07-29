CREATE INDEX IF NOT EXISTS "idx_leads_email_batch_ready"
  ON "leads" (
    "opportunity_score" DESC,
    "pain_score" DESC,
    "created_at" ASC,
    "id" ASC
  )
  WHERE "email_enrichment_status" IN ('pending', 'retryable')
    AND "email_verification_status" <> 'verified'
    AND (
      NULLIF("owner_email", '') IS NOT NULL
      OR NULLIF("email", '') IS NOT NULL
      OR NULLIF("website", '') IS NOT NULL
    )
    AND "outreach_status" NOT IN ('do_not_contact', 'contacted', 'replied');

CREATE INDEX IF NOT EXISTS "idx_leads_call_campaign_ready"
  ON "leads" (
    "region",
    "opportunity_score" DESC,
    "pain_score" DESC,
    "created_at" DESC
  )
  WHERE "outreach_status" = 'not_contacted'
    AND "phone_e164" ~ '^\+[1-9][0-9]{7,14}$';

CREATE INDEX IF NOT EXISTS "idx_leads_call_export_ready"
  ON "leads" (
    "opportunity_score" DESC,
    "pain_score" DESC,
    "created_at" ASC,
    "id" ASC
  )
  WHERE "outreach_status" = 'not_contacted'
    AND "dnc_status" = 'clear'
    AND "phone_e164" ~ '^\+[1-9][0-9]{7,14}$';
