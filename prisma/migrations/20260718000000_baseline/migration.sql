-- Baseline of the existing production schema introspected on 2026-07-18.
-- This migration is marked as applied and must never be executed on the
-- existing database. It allows future migrations to start from real tables.

CREATE SCHEMA IF NOT EXISTS "public";

CREATE TABLE "export_history" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "task_ids" UUID[],
    "leads_count" INTEGER NOT NULL DEFAULT 0,
    "filename" TEXT NOT NULL,
    "exported_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "export_history_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "leads" (
    "id" BIGSERIAL NOT NULL,
    "task_id" UUID,
    "source" TEXT DEFAULT 'yellow_pages',
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "website" TEXT,
    "street" TEXT,
    "city" TEXT,
    "region" TEXT,
    "postal_code" TEXT,
    "address" TEXT,
    "category" TEXT,
    "source_url" TEXT,
    "keyword" TEXT,
    "location" TEXT,
    "country" TEXT DEFAULT 'US',
    "raw_location" TEXT,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "business_profile" TEXT,
    "is_active" BOOLEAN DEFAULT true,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "login_requests" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "requested_at" TIMESTAMPTZ(6) NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "status" TEXT NOT NULL,
    CONSTRAINT "login_requests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "scrape_tasks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "keyword" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "sources" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "status" TEXT DEFAULT 'running',
    "leads_count" INTEGER DEFAULT 0,
    "provider" TEXT DEFAULT 'yellow_pages',
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(6),
    "review_reason" TEXT,
    CONSTRAINT "scrape_tasks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "task_locks" (
    "lock_key" TEXT NOT NULL,
    "locked_at" TIMESTAMPTZ(6) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "task_locks_pkey" PRIMARY KEY ("lock_key")
);

CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'user',
    "approved" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "name" TEXT DEFAULT '',
    "password_hash" TEXT,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "idx_export_history_user" ON "export_history"("user_id");
CREATE UNIQUE INDEX "unique_lead_per_task" ON "leads"("name", "phone");
CREATE INDEX "idx_login_requests_status" ON "login_requests"("status");
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE INDEX "idx_users_approved" ON "users"("approved");
CREATE INDEX "idx_users_email" ON "users"("email");
CREATE INDEX "idx_users_role" ON "users"("role");

ALTER TABLE "leads"
ADD CONSTRAINT "leads_task_id_fkey"
FOREIGN KEY ("task_id") REFERENCES "scrape_tasks"("id")
ON DELETE CASCADE ON UPDATE NO ACTION;
