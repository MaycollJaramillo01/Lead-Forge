ALTER TABLE "leads"
  ADD COLUMN IF NOT EXISTS "email_confidence" INTEGER,
  ADD COLUMN IF NOT EXISTS "email_verification_status" VARCHAR(24) NOT NULL DEFAULT 'unverified',
  ADD COLUMN IF NOT EXISTS "email_verification_source" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "email_verified_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "email_enrichment_status" VARCHAR(24) NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS "email_enrichment_attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "email_enrichment_error" TEXT,
  ADD COLUMN IF NOT EXISTS "email_enrichment_next_attempt_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "phone_e164" VARCHAR(32),
  ADD COLUMN IF NOT EXISTS "phone_timezone" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "dnc_status" VARCHAR(24) NOT NULL DEFAULT 'not_checked',
  ADD COLUMN IF NOT EXISTS "dnc_checked_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "dnc_source" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "outreach_channel" VARCHAR(16),
  ADD COLUMN IF NOT EXISTS "outreach_batch_id" UUID,
  ADD COLUMN IF NOT EXISTS "outreach_reserved_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "last_contacted_at" TIMESTAMPTZ;

UPDATE "leads"
SET "phone_e164" = "phone"
WHERE "phone_e164" IS NULL
  AND "phone" ~ '^\+[1-9][0-9]{7,14}$';

ALTER TABLE "leads"
  DROP CONSTRAINT IF EXISTS "leads_email_confidence_range",
  ADD CONSTRAINT "leads_email_confidence_range"
    CHECK ("email_confidence" IS NULL OR "email_confidence" BETWEEN 0 AND 100),
  DROP CONSTRAINT IF EXISTS "leads_email_verification_status_valid",
  ADD CONSTRAINT "leads_email_verification_status_valid"
    CHECK ("email_verification_status" IN ('unverified', 'mx_valid', 'verified', 'risky', 'invalid')),
  DROP CONSTRAINT IF EXISTS "leads_email_enrichment_status_valid",
  ADD CONSTRAINT "leads_email_enrichment_status_valid"
    CHECK ("email_enrichment_status" IN ('pending', 'processing', 'completed', 'not_found', 'retryable', 'invalid')),
  DROP CONSTRAINT IF EXISTS "leads_dnc_status_valid",
  ADD CONSTRAINT "leads_dnc_status_valid"
    CHECK ("dnc_status" IN ('not_checked', 'clear', 'matched', 'error')),
  DROP CONSTRAINT IF EXISTS "leads_outreach_channel_valid",
  ADD CONSTRAINT "leads_outreach_channel_valid"
    CHECK ("outreach_channel" IS NULL OR "outreach_channel" IN ('email', 'call')),
  DROP CONSTRAINT IF EXISTS "leads_outreach_status_valid",
  ADD CONSTRAINT "leads_outreach_status_valid"
    CHECK ("outreach_status" IN ('not_contacted', 'reserved', 'contacted', 'replied', 'do_not_contact'));

CREATE INDEX IF NOT EXISTS "idx_leads_email_enrichment_queue"
  ON "leads" ("email_enrichment_status", "opportunity_score" DESC);
CREATE INDEX IF NOT EXISTS "idx_leads_email_verification"
  ON "leads" ("email_verification_status", "opportunity_score" DESC);
CREATE INDEX IF NOT EXISTS "idx_leads_dnc_status" ON "leads" ("dnc_status");
CREATE INDEX IF NOT EXISTS "idx_leads_outreach_batch" ON "leads" ("outreach_batch_id");

CREATE TABLE IF NOT EXISTS "contact_suppressions" (
  "id" BIGSERIAL PRIMARY KEY,
  "contact_type" VARCHAR(16) NOT NULL,
  "contact_value" VARCHAR(320) NOT NULL,
  "reason" VARCHAR(120) NOT NULL,
  "source" VARCHAR(120),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "contact_suppressions_type_valid"
    CHECK ("contact_type" IN ('email', 'phone')),
  CONSTRAINT "contact_suppressions_type_value"
    UNIQUE ("contact_type", "contact_value")
);

CREATE INDEX IF NOT EXISTS "contact_suppressions_created_at"
  ON "contact_suppressions" ("created_at");

ALTER TABLE "scrape_tasks"
  ADD COLUMN IF NOT EXISTS "last_enqueued_at" TIMESTAMPTZ DEFAULT NOW();
