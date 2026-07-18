-- Remove persisted Yelp API content. Yelp Places content may not be used as a
-- commercial lead database without a separate written commercial agreement.
DELETE FROM "leads"
WHERE LOWER(COALESCE("source", '')) = 'yelp'
   OR COALESCE("source_url", '') ILIKE '%yelp.com%';

-- The live task model is the single orchestration source of truth.
ALTER TABLE "scrape_tasks"
    ALTER COLUMN "status" SET DEFAULT 'queued',
    ADD COLUMN "request_payload" JSONB NOT NULL DEFAULT '{}'::JSONB,
    ADD COLUMN "attempt_count" INTEGER NOT NULL DEFAULT 0;

-- Persist normalized identity and transparent commercial-opportunity scores.
ALTER TABLE "leads"
    ADD COLUMN "email" TEXT,
    ADD COLUMN "email_source_url" TEXT,
    ADD COLUMN "normalized_name" TEXT,
    ADD COLUMN "dedupe_key" TEXT,
    ADD COLUMN "opportunity_score" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "website_fit_score" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "ads_fit_score" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "contactability_score" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "opportunity_band" TEXT NOT NULL DEFAULT 'cold',
    ADD COLUMN "score_breakdown" JSONB NOT NULL DEFAULT '{}'::JSONB,
    ADD COLUMN "score_version" INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN "audit_data" JSONB,
    ADD COLUMN "source_metadata" JSONB,
    ADD COLUMN "audited_at" TIMESTAMPTZ(6),
    ADD COLUMN "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Normalize legacy rows without merging or deleting them. Only the oldest row
-- for a duplicated key receives the unique key; future discoveries attach to it.
WITH prepared AS (
    SELECT
        "id",
        TRIM(REGEXP_REPLACE(LOWER("name"), '[^a-z0-9]+', ' ', 'g')) AS normalized,
        TRIM(REGEXP_REPLACE(LOWER("name"), '[^a-z0-9]+', ' ', 'g'))
          || '|' || LEFT(REGEXP_REPLACE(COALESCE("postal_code", ''), '[^0-9]', '', 'g'), 5)
          || '|' || RIGHT(REGEXP_REPLACE(COALESCE("phone", ''), '[^0-9]', '', 'g'), 7) AS candidate_key
    FROM "leads"
), ranked AS (
    SELECT
        "id",
        normalized,
        candidate_key,
        ROW_NUMBER() OVER (PARTITION BY candidate_key ORDER BY "id") AS duplicate_rank
    FROM prepared
)
UPDATE "leads" AS lead
SET
    "normalized_name" = ranked.normalized,
    "dedupe_key" = CASE WHEN ranked.duplicate_rank = 1 THEN ranked.candidate_key ELSE NULL END
FROM ranked
WHERE lead."id" = ranked."id";

ALTER TABLE "leads" DROP CONSTRAINT IF EXISTS "unique_lead_per_task";
CREATE UNIQUE INDEX "leads_dedupe_key_unique"
    ON "leads"("dedupe_key")
    WHERE "dedupe_key" IS NOT NULL;
CREATE INDEX "leads_opportunity_rank"
    ON "leads"("opportunity_score" DESC, "created_at" DESC);
CREATE INDEX "leads_normalized_name"
    ON "leads"("normalized_name");

ALTER TABLE "leads"
    ADD CONSTRAINT "leads_opportunity_score_check" CHECK ("opportunity_score" BETWEEN 0 AND 100),
    ADD CONSTRAINT "leads_website_fit_score_check" CHECK ("website_fit_score" BETWEEN 0 AND 100),
    ADD CONSTRAINT "leads_ads_fit_score_check" CHECK ("ads_fit_score" BETWEEN 0 AND 100),
    ADD CONSTRAINT "leads_contactability_score_check" CHECK ("contactability_score" BETWEEN 0 AND 100),
    ADD CONSTRAINT "leads_opportunity_band_check" CHECK ("opportunity_band" IN ('hot', 'warm', 'cold'));

-- A lead can be rediscovered by many tasks without duplicating the business.
CREATE TABLE "task_leads" (
    "task_id" UUID NOT NULL,
    "lead_id" BIGINT NOT NULL,
    "matched_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "task_leads_pkey" PRIMARY KEY ("task_id", "lead_id"),
    CONSTRAINT "task_leads_task_id_fkey" FOREIGN KEY ("task_id")
        REFERENCES "scrape_tasks"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT "task_leads_lead_id_fkey" FOREIGN KEY ("lead_id")
        REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE NO ACTION
);

INSERT INTO "task_leads" ("task_id", "lead_id")
SELECT "task_id", "id"
FROM "leads"
WHERE "task_id" IS NOT NULL
ON CONFLICT DO NOTHING;

CREATE INDEX "task_leads_lead_id" ON "task_leads"("lead_id");

-- Usage logging now follows the live SQL stack instead of removed Prisma models.
CREATE TABLE "api_usage_logs" (
    "id" BIGSERIAL NOT NULL,
    "provider" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "http_status" INTEGER,
    "credits_used" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "cost_usd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "request_hash" TEXT,
    "cached" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "api_usage_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "api_usage_logs_provider_created_at"
    ON "api_usage_logs"("provider", "created_at");
