-- Preserve exactly what was captured for each search even when the shared lead
-- record is enriched or rediscovered later.
ALTER TABLE "task_leads"
    ADD COLUMN "business_name_snapshot" TEXT,
    ADD COLUMN "phone_snapshot" TEXT,
    ADD COLUMN "phone_source_snapshot" TEXT,
    ADD COLUMN "source_snapshot" TEXT,
    ADD COLUMN "captured_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "task_leads" AS tl
SET
    "business_name_snapshot" = l."name",
    "phone_snapshot" = l."phone",
    "phone_source_snapshot" = CASE
        WHEN NULLIF(l."phone", '') IS NOT NULL THEN COALESCE(l."source", 'legacy_lead')
        ELSE NULL
    END,
    "source_snapshot" = l."source"
FROM "leads" AS l
WHERE l."id" = tl."lead_id";

ALTER TABLE "task_leads"
    ALTER COLUMN "business_name_snapshot" SET NOT NULL;

CREATE OR REPLACE FUNCTION prevent_task_lead_contact_snapshot_update()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW."business_name_snapshot" IS DISTINCT FROM OLD."business_name_snapshot"
       OR NEW."phone_snapshot" IS DISTINCT FROM OLD."phone_snapshot"
       OR NEW."phone_source_snapshot" IS DISTINCT FROM OLD."phone_source_snapshot"
       OR NEW."source_snapshot" IS DISTINCT FROM OLD."source_snapshot"
       OR NEW."captured_at" IS DISTINCT FROM OLD."captured_at" THEN
        RAISE EXCEPTION 'task lead contact snapshots are immutable';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "task_leads_contact_snapshot_immutable"
BEFORE UPDATE OF
    "business_name_snapshot", "phone_snapshot", "phone_source_snapshot",
    "source_snapshot", "captured_at"
ON "task_leads"
FOR EACH ROW
EXECUTE FUNCTION prevent_task_lead_contact_snapshot_update();
