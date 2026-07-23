-- Fixed-window rate limiting store (idempotent so it is safe to re-apply).
CREATE TABLE IF NOT EXISTS "rate_limits" (
  "key" TEXT PRIMARY KEY,
  "count" INTEGER NOT NULL DEFAULT 0,
  "window_start" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);
