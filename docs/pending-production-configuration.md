# LeadForge: configuración pendiente de producción

Última actualización: 2026-07-29.

Este documento enumera únicamente acciones pendientes. El código, las
migraciones y los backfills de esta entrega ya fueron validados localmente.
No iniciar campañas hasta completar todos los elementos marcados como P0.

## P0 — despliegue y procesos en segundo plano

- [ ] Crear o confirmar en Vercel las variables `DATABASE_URL` y `DIRECT_URL`
      apuntando al proyecto Neon correcto.
- [ ] Generar un `AUTH_SECRET` de producción independiente y configurarlo en
      Vercel.
- [ ] Configurar `INNGEST_EVENT_KEY` e `INNGEST_SIGNING_KEY` en producción.
- [ ] Confirmar que `https://<dominio>/api/inngest` es accesible por Inngest.
      La protección SSO de Vercel no debe interceptar las solicitudes firmadas
      de Inngest.
- [ ] Sincronizar la aplicación en el panel de Inngest y comprobar que aparecen:
      `execute-scrape-task`, el reconciliador de tareas y el batch diario de
      enriquecimiento de email.
- [ ] Ejecutar una tarea controlada y comprobar el flujo
      `queued -> running -> completed`.
- [ ] Forzar en staging una tarea con lock vencido y comprobar que el
      reconciliador la vuelve a encolar una sola vez.
- [ ] Desplegar nuevamente después de configurar las variables y revisar
      `/api/health`, logs de Vercel y ejecuciones de Inngest.

## P0 — enriquecimiento y campaña de email

- [ ] Contratar el nivel de Hunter que corresponda al volumen de campaña.
- [ ] Configurar `HUNTER_API_KEY`.
- [ ] Alinear `BUDGET_HUNTER_MONTHLY` con los créditos comprados. La
      configuración inicial recomendada es `2000`.
- [ ] Configurar `EMAIL_ENRICHMENT_DAILY_LIMIT=67` para distribuir unos 2,000
      candidatos durante un mes.
- [ ] Ejecutar un batch pequeño en producción y confirmar en
      `api_usage_logs` que el guard de presupuesto no excede el límite.
- [ ] Elegir la plataforma de envío y configurar dominio remitente, SPF, DKIM,
      DMARC, return path, tracking domain y manejo de rebotes.
- [ ] Definir la dirección postal válida que aparecerá en cada mensaje.
- [ ] Implementar y probar el enlace de unsubscribe antes del primer envío.
- [ ] Conectar los opt-outs, complaints y hard bounces del proveedor con
      `contact_suppressions`.
- [ ] Verificar nuevamente los registros `mx_valid` o antiguos antes de
      enviarlos. Sólo `email_verification_status=verified` debe entrar a una
      campaña.
- [ ] Hacer warm-up del dominio y limitar el primer envío a un lote controlado.

## P0 — llamadas y DNC

- [ ] Elegir un proveedor autorizado de depuración National DNC para Estados
      Unidos y TPS/CTPS para Reino Unido, cuando corresponda.
- [ ] Exportar la lista DNC desde LeadForge, procesarla con el proveedor e
      importar el resultado mediante `/api/leads/dnc`.
- [ ] Guardar en cada resultado `dnc_status`, `dnc_source` y
      `dnc_checked_at`. El nombre de la fuente debe identificar jurisdicción y
      fecha del dataset.
- [ ] Confirmar que ninguna fila con estado distinto de `clear` entra al CSV
      del dialer.
- [ ] Configurar el dialer para usar `phone_e164`, la zona IANA exportada y una
      ventana máxima de 08:00 a 21:00 en la hora local del destinatario.
- [ ] Configurar Caller ID, identificación del agente, disclosure de propósito
      comercial y una disposición inmediata de "do not call".
- [ ] Conectar esa disposición con `contact_suppressions`.
- [ ] Definir el procedimiento para marcar el batch como contactado o liberarlo
      mediante `/api/outreach/batches/{id}`.

## P0 — capacidad de scraping

- [ ] Sustituir el endpoint público de Overpass por una instancia propia o un
      proveedor con SLA. La prueba de 100 tareas con concurrencia 6 tuvo 55%
      de errores.
- [ ] Mantener una concurrencia inferior a 6 hasta validar el nuevo proveedor.
- [ ] Configurar `OVERPASS_ENDPOINT` con el endpoint elegido.
- [ ] Configurar `GEOAPIFY_API_KEY` como fuente complementaria y confirmar su
      límite contratado.
- [ ] Configurar `PAGESPEED_API_KEY` y mantener
      `BUDGET_PAGESPEED_DAILY` dentro de la cuota disponible.
- [ ] Repetir la prueba de 100 tareas y exigir drenaje completo, cero locks
      abandonados y una tasa de error aceptada por el negocio antes de escalar.

## P1 — datos y operación

- [ ] Corregir o enriquecer los 1,315 teléfonos E.164 que todavía no tienen
      zona horaria; 1,225 carecen de estado/región.
- [ ] Revisar manualmente los 603 leads que no tienen canal utilizable.
- [ ] Confirmar diariamente que no existan filas de enriquecimiento en
      `processing` por más de 15 minutos.
- [ ] Definir retención de evidencias DNC, opt-outs, batches y disposiciones de
      llamadas.
- [ ] Crear alertas para errores de Inngest, respuestas 429/5xx de proveedores,
      presupuesto agotado y crecimiento de la cola.
- [ ] Registrar bounce rate, complaint rate, unsubscribe rate, contactos y
      conversiones por `outreach_batch_id`.

## P1 — seguridad y mantenimiento

- [ ] Revisar y actualizar las dependencias de producción reportadas por
      `npm audit --omit=dev`, especialmente Auth.js/Next.js, con pruebas de
      regresión de login y sesiones.
- [ ] Confirmar que ninguna clave de proveedor usa prefijo `NEXT_PUBLIC_`.
- [ ] Rotar cualquier secreto que haya sido compartido fuera del gestor de
      secretos.
- [ ] Limitar el acceso administrativo, verificar backups de Neon y probar una
      restauración.

## Gate final antes de campañas

Ejecutar sobre el commit que se desplegará:

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npx prisma migrate status
```

La campaña de email queda habilitada sólo cuando el sender, unsubscribe,
supresiones y verificación estén operativos. La campaña de llamadas queda
habilitada sólo cuando exista evidencia DNC vigente y el CSV del dialer no
contenga registros bloqueados.
