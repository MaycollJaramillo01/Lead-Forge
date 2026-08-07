-- Convergencia de tipos entre una base nueva y producción.
--
-- `workspaces` y `workspace_members` se crearon a mano con
-- scripts/migrate-multi-tenant.ts usando VARCHAR(255)/(100)/(50). La migración
-- 20260804010000 las declaró después con VARCHAR sin longitud, pero como usa
-- CREATE TABLE IF NOT EXISTS, en producción fue un no-op y los tipos con
-- longitud se quedaron. Resultado: una base nueva salía con tipos distintos a
-- los de producción y `prisma migrate diff` reportaba drift para siempre.
--
-- No se puede editar 20260804010000 porque ya está aplicada y Prisma valida su
-- checksum. Esto normaliza hacia lo que producción ya tiene: allí es un no-op
-- (Postgres no reescribe la tabla si el tipo no cambia) y en una base nueva
-- ajusta los tres tipos.

ALTER TABLE "workspaces"
  ALTER COLUMN "name" TYPE VARCHAR(255),
  ALTER COLUMN "slug" TYPE VARCHAR(100);

ALTER TABLE "workspace_members"
  ALTER COLUMN "role" TYPE VARCHAR(50);
