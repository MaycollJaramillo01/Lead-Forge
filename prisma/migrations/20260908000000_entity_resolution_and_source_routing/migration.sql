-- Multi-signal entity resolution. dedupe_key remains populated for backwards
-- compatibility, while all new upserts conflict on the workspace entity key.
ALTER TABLE "leads"
  ADD COLUMN IF NOT EXISTS "entity_key" TEXT,
  ADD COLUMN IF NOT EXISTS "canonical_domain" TEXT,
  ADD COLUMN IF NOT EXISTS "normalized_address" TEXT,
  ADD COLUMN IF NOT EXISTS "entity_sources" JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS "entity_source_keys" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "entity_resolution_version" INTEGER NOT NULL DEFAULT 1;

UPDATE "leads"
SET
  "entity_key" = COALESCE("entity_key", "dedupe_key"),
  "canonical_domain" = COALESCE(
    "canonical_domain",
    NULLIF(
      split_part(
        regexp_replace(
          lower(split_part(regexp_replace("website", '^https?://', '', 'i'), '/', 1)),
          '^www\.',
          ''
        ),
        ':',
        1
      ),
      ''
    )
  ),
  "normalized_address" = COALESCE(
    "normalized_address",
    CASE WHEN NULLIF(trim(COALESCE("address", '')), '') IS NULL THEN NULL
      ELSE trim(regexp_replace(
        lower(concat_ws(' ', "address", "city", "region", "postal_code", "country")),
        '[^a-z0-9]+',
        ' ',
        'g'
      ))
    END
  ),
  "entity_sources" = CASE
    WHEN COALESCE("entity_sources", '{}'::jsonb) <> '{}'::jsonb THEN "entity_sources"
    WHEN NULLIF(COALESCE("source_metadata"->>'sourceId', ''), '') IS NOT NULL
      THEN jsonb_build_object(COALESCE(NULLIF("source", ''), 'legacy'), "source_metadata"->>'sourceId')
    ELSE '{}'::jsonb
  END;

UPDATE "leads"
SET "entity_source_keys" = ARRAY(
  SELECT
    trim(regexp_replace(lower(source_pair.key), '[^a-z0-9]+', ' ', 'g')) || ':' ||
    trim(regexp_replace(lower(source_pair.value), '[^a-z0-9]+', ' ', 'g'))
  FROM jsonb_each_text(COALESCE("leads"."entity_sources", '{}'::jsonb)) AS source_pair
  ORDER BY 1
)
WHERE cardinality("entity_source_keys") = 0;

CREATE UNIQUE INDEX IF NOT EXISTS "leads_workspace_entity_key_unique"
  ON "leads" ("workspace_id", "entity_key")
  WHERE "entity_key" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_leads_workspace_domain"
  ON "leads" ("workspace_id", "canonical_domain");
CREATE INDEX IF NOT EXISTS "idx_leads_workspace_phone"
  ON "leads" ("workspace_id", "phone_e164");
CREATE INDEX IF NOT EXISTS "idx_leads_workspace_address"
  ON "leads" ("workspace_id", "normalized_address");
CREATE INDEX IF NOT EXISTS "idx_leads_workspace_name_postal"
  ON "leads" ("workspace_id", "normalized_name", "postal_code");
CREATE INDEX IF NOT EXISTS "idx_leads_entity_source_keys"
  ON "leads" USING GIN ("entity_source_keys");

ALTER TABLE "scrape_tasks"
  ADD COLUMN IF NOT EXISTS "source_stats" JSONB;
