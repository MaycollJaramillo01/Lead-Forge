ALTER TABLE "leads"
  ADD COLUMN IF NOT EXISTS "synced_to_smartlead" BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS "smartlead_synced_at" TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS "idx_leads_smartlead_pending"
  ON "leads" ("synced_to_smartlead", "created_at" ASC, "id");
