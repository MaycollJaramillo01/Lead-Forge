-- Keep the database aligned with the single-tenant, server-only access model.
-- These tables were owned by the application role, so their previous RLS flag
-- had no effect and had no policies to reproduce in migrations.
ALTER TABLE "leads" DISABLE ROW LEVEL SECURITY;
ALTER TABLE "scrape_tasks" DISABLE ROW LEVEL SECURITY;
ALTER TABLE "users" DISABLE ROW LEVEL SECURITY;

ALTER TABLE "users"
  DROP CONSTRAINT IF EXISTS "users_role_valid",
  ADD CONSTRAINT "users_role_valid" CHECK ("role" IN ('admin', 'user'));

CREATE TABLE IF NOT EXISTS "security_audit_logs" (
  "id" BIGSERIAL PRIMARY KEY,
  "actor_user_id" UUID NOT NULL,
  "action" TEXT NOT NULL,
  "target_type" TEXT NOT NULL,
  "target_id" TEXT,
  "metadata" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "security_audit_logs_actor_created_at"
  ON "security_audit_logs" ("actor_user_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "security_audit_logs_action_created_at"
  ON "security_audit_logs" ("action", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "security_audit_logs_created_at"
  ON "security_audit_logs" ("created_at");

CREATE INDEX IF NOT EXISTS "idx_login_requests_requested_at"
  ON "login_requests" ("requested_at");
CREATE INDEX IF NOT EXISTS "idx_login_requests_failed_email_time"
  ON "login_requests" ("email", "requested_at" DESC)
  WHERE "status" = 'fail';
CREATE INDEX IF NOT EXISTS "idx_login_requests_failed_ip_time"
  ON "login_requests" ("ip_address", "requested_at" DESC)
  WHERE "status" = 'fail' AND "ip_address" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_export_history_exported_at"
  ON "export_history" ("exported_at");
