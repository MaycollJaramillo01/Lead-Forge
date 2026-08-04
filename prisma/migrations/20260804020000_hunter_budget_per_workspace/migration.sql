-- El presupuesto mensual de Hunter deja de ser un pozo común: cada subcuenta
-- tiene su tajada. Sin esto un solo lote podía consumir la cuota entera de la
-- agencia en una subcuenta y dejar a las demás sin enriquecer en todo el mes.

ALTER TABLE "workspaces"
  ADD COLUMN IF NOT EXISTS "hunter_budget_share" NUMERIC(5,4);

COMMENT ON COLUMN "workspaces"."hunter_budget_share" IS
  'Fracción de BUDGET_HUNTER_MONTHLY reservada a esta subcuenta (0 < x <= 1). NULL = se reparte en partes iguales lo que quede libre.';

-- Una cuota de 5.0 vaciaría el presupuesto sin que nadie lo note hasta la
-- factura, así que el rango se valida en la base y no solo en la aplicación.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'workspaces_hunter_budget_share_range'
  ) THEN
    ALTER TABLE "workspaces"
      ADD CONSTRAINT "workspaces_hunter_budget_share_range"
      CHECK (
        "hunter_budget_share" IS NULL
        OR ("hunter_budget_share" > 0 AND "hunter_budget_share" <= 1)
      );
  END IF;
END $$;

-- Para topes por subcuenta hay que saber quién consumió cada slot; hasta ahora
-- el log era global por proveedor.
ALTER TABLE "api_usage_logs"
  ADD COLUMN IF NOT EXISTS "workspace_id" UUID REFERENCES "workspaces"("id") ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS "api_usage_logs_provider_workspace_created_idx"
  ON "api_usage_logs" ("provider", "workspace_id", "created_at" DESC);

-- Reparto pedido: Cluster 30%, Test1 40%. La subcuenta restante queda en NULL
-- y se lleva el 30% libre por la regla de arriba.
UPDATE "workspaces" SET "hunter_budget_share" = 0.30 WHERE "name" ILIKE 'cluster%';
UPDATE "workspaces" SET "hunter_budget_share" = 0.40 WHERE "name" ILIKE 'test1%';
