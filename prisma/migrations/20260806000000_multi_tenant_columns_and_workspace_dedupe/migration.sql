-- La migración 20260804010000 declaró `workspaces` y `workspace_members`, pero
-- las columnas `workspace_id` del resto de las tablas seguían existiendo SOLO en
-- producción, creadas a mano por scripts/migrate-multi-tenant.ts. Consecuencia:
-- `prisma migrate deploy` sobre una base limpia levantaba una app rota (las 79
-- referencias a workspace_id fallaban), y `prisma migrate dev` contra la forma
-- de producción proponía DROPearlas. Esto las declara de forma idempotente para
-- que producción no cambie y un entorno limpio quede igual.
--
-- Es intencionalmente idéntico a lo que hizo scripts/migrate-multi-tenant.ts.

ALTER TABLE "leads"
  ADD COLUMN IF NOT EXISTS "workspace_id" UUID REFERENCES "workspaces"("id") ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "idx_leads_workspace" ON "leads" ("workspace_id");

ALTER TABLE "scrape_tasks"
  ADD COLUMN IF NOT EXISTS "workspace_id" UUID REFERENCES "workspaces"("id") ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "idx_scrape_tasks_workspace" ON "scrape_tasks" ("workspace_id");

ALTER TABLE "export_history"
  ADD COLUMN IF NOT EXISTS "workspace_id" UUID REFERENCES "workspaces"("id") ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "idx_export_history_workspace" ON "export_history" ("workspace_id");

ALTER TABLE "smartlead_sync_runs"
  ADD COLUMN IF NOT EXISTS "workspace_id" UUID REFERENCES "workspaces"("id") ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "idx_smartlead_sync_runs_workspace"
  ON "smartlead_sync_runs" ("workspace_id");

-- ---------------------------------------------------------------------------
-- El dedupe deja de ser global y pasa a ser por subcuenta.
--
-- `leads_dedupe_key_unique` se creó en 20260718010000, antes de que existiera el
-- multi-tenant, y era UNIQUE sobre dedupe_key a secas. Con varias subcuentas eso
-- significaba que el segundo cliente que capturaba el mismo negocio disparaba el
-- ON CONFLICT contra la fila del PRIMERO: le pisaba los scores y metadatos, no
-- creaba fila propia (workspace_id no estaba en el SET) y encima quedaba ligado
-- por task_leads. La tarea cerraba con leads_count > 0 y el cliente no veía
-- ningún lead. Cada subcuenta es un inventario independiente: la clave única
-- tiene que incluir a quién pertenece.
--
-- No puede fallar por duplicados preexistentes: el índice global que se elimina
-- acá impedía justamente que existieran.
CREATE UNIQUE INDEX IF NOT EXISTS "leads_workspace_dedupe_key_unique"
  ON "leads" ("workspace_id", "dedupe_key")
  WHERE "dedupe_key" IS NOT NULL;

DROP INDEX IF EXISTS "leads_dedupe_key_unique";
