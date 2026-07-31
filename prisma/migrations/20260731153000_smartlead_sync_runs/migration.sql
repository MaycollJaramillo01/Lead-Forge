CREATE TABLE IF NOT EXISTS "smartlead_sync_runs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "campaign_id" TEXT NOT NULL,
  "campaign_name" TEXT,
  "requested_by" UUID NOT NULL,
  "requested_count" INTEGER NOT NULL,
  "selected_count" INTEGER NOT NULL DEFAULT 0,
  "enriched_count" INTEGER NOT NULL DEFAULT 0,
  "enrichment_failed_count" INTEGER NOT NULL DEFAULT 0,
  "sent_count" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'queued',
  "event_id" TEXT,
  "error" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "started_at" TIMESTAMPTZ,
  "completed_at" TIMESTAMPTZ,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "smartlead_sync_runs_requested_count_check"
    CHECK (requested_count BETWEEN 1 AND 400),
  CONSTRAINT "smartlead_sync_runs_counts_check"
    CHECK (
      selected_count >= 0
      AND enriched_count >= 0
      AND enrichment_failed_count >= 0
      AND sent_count >= 0
    ),
  CONSTRAINT "smartlead_sync_runs_status_check"
    CHECK (status IN ('queued', 'enriching', 'sending', 'completed', 'partial', 'failed', 'untracked'))
);

CREATE UNIQUE INDEX IF NOT EXISTS "smartlead_sync_runs_event_id_key"
  ON "smartlead_sync_runs" ("event_id")
  WHERE "event_id" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "smartlead_sync_runs_status_created_at"
  ON "smartlead_sync_runs" ("status", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "smartlead_sync_runs_campaign_created_at"
  ON "smartlead_sync_runs" ("campaign_id", "created_at" DESC);

-- Preserve recent queue requests made before run tracking existed. They are
-- treated as active for up to four hours, preventing another large batch from
-- being added while the older Inngest jobs may still be running.
INSERT INTO "smartlead_sync_runs" (
  "campaign_id",
  "requested_by",
  "requested_count",
  "status",
  "event_id",
  "created_at",
  "updated_at"
)
SELECT
  audit.target_id,
  audit.actor_user_id,
  LEAST(400, GREATEST(1, CASE
    WHEN audit.metadata->>'limit' ~ '^[0-9]+$' THEN (audit.metadata->>'limit')::integer
    ELSE 200
  END)),
  CASE
    WHEN audit.created_at >= NOW() - INTERVAL '4 hours' THEN 'queued'
    ELSE 'untracked'
  END,
  audit.metadata->'eventIds'->>0,
  audit.created_at,
  audit.created_at
FROM security_audit_logs audit
WHERE audit.action = 'smartlead.sync_queued'
  AND audit.target_id IS NOT NULL
  AND audit.metadata->'eventIds'->>0 IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM smartlead_sync_runs run
    WHERE run.event_id = audit.metadata->'eventIds'->>0
  );
