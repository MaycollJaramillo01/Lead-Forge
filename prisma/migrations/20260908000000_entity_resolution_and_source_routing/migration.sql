-- Multi-signal entity resolution metadata. The existing partial unique index
-- on (workspace_id, dedupe_key) remains the physical identity constraint: new
-- writes place the resolved entity key in that indexed legacy column too.
--
-- Deliberately no historical backfill or additional lead indexes here. The
-- production Neon project is close to its storage ceiling; rewriting 243k
-- rows or duplicating the 20 MB identity index would make the migration fail.
ALTER TABLE "leads"
  ADD COLUMN IF NOT EXISTS "entity_key" TEXT,
  ADD COLUMN IF NOT EXISTS "canonical_domain" TEXT,
  ADD COLUMN IF NOT EXISTS "normalized_address" TEXT,
  ADD COLUMN IF NOT EXISTS "entity_sources" JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS "entity_source_keys" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "entity_resolution_version" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "scrape_tasks"
  ADD COLUMN IF NOT EXISTS "source_stats" JSONB;
