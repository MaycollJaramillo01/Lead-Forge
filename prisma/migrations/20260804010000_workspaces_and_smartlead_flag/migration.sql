-- Las tablas de subcuentas se crearon a mano contra la base de produccion y
-- nunca entraron a migraciones: prisma/ no tenia ni una referencia a workspaces,
-- asi que una base nueva arrancaba sin la capa multi-tenant de la que depende
-- toda la app. Esto las declara de forma idempotente para que produccion no
-- cambie y un entorno limpio quede igual.

CREATE TABLE IF NOT EXISTS "workspaces" (
  "id"         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "name"       VARCHAR NOT NULL,
  "slug"       VARCHAR NOT NULL UNIQUE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "workspace_members" (
  "workspace_id" UUID NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "user_id"      UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "role"         VARCHAR NOT NULL DEFAULT 'member',
  "added_at"     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("workspace_id", "user_id")
);

CREATE INDEX IF NOT EXISTS "idx_workspace_members_user"
  ON "workspace_members" ("user_id");

-- Las integraciones externas son por cliente: el cron de Smartlead solo debe
-- recorrer las subcuentas que la tengan contratada, no todo el inventario.
ALTER TABLE "workspaces"
  ADD COLUMN IF NOT EXISTS "smartlead_enabled" BOOLEAN NOT NULL DEFAULT false;
