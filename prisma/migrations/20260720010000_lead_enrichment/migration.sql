ALTER TABLE "leads"
  ADD COLUMN IF NOT EXISTS "rating" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "reviews_count" INTEGER,
  ADD COLUMN IF NOT EXISTS "owner_email" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "owner_name" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "owner_position" VARCHAR(160),
  ADD COLUMN IF NOT EXISTS "page_speed_score" INTEGER,
  ADD COLUMN IF NOT EXISTS "page_speed_issues" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "has_ssl" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "tech_stack" JSONB,
  ADD COLUMN IF NOT EXISTS "has_cms" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "social_profiles" JSONB,
  ADD COLUMN IF NOT EXISTS "pain_score" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "pain_signals" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "recommended_service" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "priority" VARCHAR(20) NOT NULL DEFAULT 'low',
  ADD COLUMN IF NOT EXISTS "enriched_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "enrichment_status" VARCHAR(20) NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS "enrichment_error" TEXT,
  ADD COLUMN IF NOT EXISTS "outreach_status" VARCHAR(50) NOT NULL DEFAULT 'not_contacted';

ALTER TABLE "leads"
  DROP CONSTRAINT IF EXISTS "leads_pain_score_range",
  ADD CONSTRAINT "leads_pain_score_range" CHECK ("pain_score" BETWEEN 0 AND 100),
  DROP CONSTRAINT IF EXISTS "leads_page_speed_score_range",
  ADD CONSTRAINT "leads_page_speed_score_range" CHECK ("page_speed_score" IS NULL OR "page_speed_score" BETWEEN 0 AND 100),
  DROP CONSTRAINT IF EXISTS "leads_priority_valid",
  ADD CONSTRAINT "leads_priority_valid" CHECK ("priority" IN ('critical', 'high', 'medium', 'low')),
  DROP CONSTRAINT IF EXISTS "leads_enrichment_status_valid",
  ADD CONSTRAINT "leads_enrichment_status_valid" CHECK ("enrichment_status" IN ('pending', 'processing', 'completed', 'failed'));

CREATE INDEX IF NOT EXISTS "idx_leads_pain_score" ON "leads" ("pain_score" DESC, "created_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_leads_priority" ON "leads" ("priority");
CREATE INDEX IF NOT EXISTS "idx_leads_enrichment_status" ON "leads" ("enrichment_status");
CREATE INDEX IF NOT EXISTS "idx_leads_outreach_status" ON "leads" ("outreach_status");
