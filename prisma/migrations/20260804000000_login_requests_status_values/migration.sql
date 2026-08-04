-- La migracion 20260729030000_security_hardening empezo a guardar intentos de
-- login ('ok'/'fail'/'blocked') en login_requests y creo indices parciales sobre
-- status = 'fail', pero no amplio el CHECK, que seguia aceptando solo los
-- valores del flujo original de solicitudes de acceso. Resultado: todo INSERT
-- de auditoria fallaba y isLoginBlocked() nunca contaba nada.

ALTER TABLE "login_requests" DROP CONSTRAINT IF EXISTS "login_requests_status_check";
ALTER TABLE "login_requests" ADD CONSTRAINT "login_requests_status_check"
  CHECK ("status" IN ('pending', 'approved', 'rejected', 'ok', 'fail', 'blocked'));
