# Integracion Smartlead - Guia tecnica

## Objetivo
Esta integracion agrega una exportacion de leads hacia Smartlead con deduplicacion estricta y procesamiento asincrono por lotes.

El enfoque fue aislado para no afectar los flujos existentes de exportacion a Google Sheets y GoHighLevel.

## Alcance de archivos
- Prisma y deduplicacion: src/lib/smartlead-sync.ts
- Cliente API Smartlead: src/lib/smartlead.ts
- Job en segundo plano: src/lib/inngest/functions/smartlead-sync.ts
- Endpoint para encolar ejecuciones: src/app/api/export/smartlead/route.ts
- UI para disparar exportacion: src/app/(dashboard)/exports/smartlead-export-button.tsx
- Campos e indice de control en DB: prisma/schema.prisma

## 1) Cambios en Prisma para aislar Smartlead
En el modelo leads se agregaron dos columnas nuevas, exclusivas de Smartlead:
- synced_to_smartlead: Boolean opcional con default false
- smartlead_synced_at: DateTime opcional

Tambien se agrego un indice para optimizar la cola de pendientes:
- idx_leads_smartlead_pending sobre synced_to_smartlead, created_at ASC, id

Referencia:
- prisma/schema.prisma

### Por que esto no toca Google Sheets ni GoHighLevel
- No se alteraron columnas de exportaciones existentes.
- No se reutilizaron campos de estados de otros canales.
- Todo el estado de Smartlead queda encapsulado en columnas nuevas.

## 2) Logica de deduplicacion estricta
La deduplicacion vive en src/lib/smartlead-sync.ts y funciona en dos etapas:

### Etapa A: seleccion estricta de candidatos
Solo se seleccionan leads que cumplan ambas condiciones:
- Email no vacio: NULLIF(TRIM(email), '') IS NOT NULL
- No sincronizados aun: synced_to_smartlead = false o synced_to_smartlead IS NULL

Orden actual de procesamiento:
- created_at ASC
- id ASC

### Etapa B: confirmacion y marcado
- El envio a Smartlead se hace desde src/lib/smartlead.ts.
- Solo se considera exitoso si Smartlead responde HTTP 200 o HTTP 201.
- Unicamente si hay exito se actualizan los IDs procesados:
  - synced_to_smartlead = true
  - smartlead_synced_at = NOW()

Si la respuesta no es 200/201:
- No se marca nada como sincronizado.
- Se devuelve error tipado con status y body de respuesta.

Resultado:
- Se evita la doble exportacion del mismo lead.
- No hay falsos positivos de sincronizacion en fallos HTTP.

## 3) Procesamiento asincrono por lotes con Inngest
Para evitar timeouts en Vercel, la arquitectura se separa en dos capas:

### Capa de entrada rapida (API Route)
En src/app/api/export/smartlead/route.ts:
- Valida sesion (auth)
- Aplica rate limit
- Valida campaignId y limit con zod
- Envia evento smartlead/sync.requested a Inngest
- Responde 202 Accepted de inmediato

Esto evita ejecutar llamadas pesadas a Smartlead durante el request web.

### Capa de procesamiento (background)
En src/lib/inngest/functions/smartlead-sync.ts:
- Funcion run-smartlead-sync
- Concurrency limit = 1
- Retries = 2
- Ejecuta runSmartleadSyncBatch con campaignId y limit

Esto reduce riesgo de:
- Timeout de plataforma
- Sobrepresion por solicitudes concurrentes
- Inconsistencias de estado por ejecuciones paralelas

## 4) Variable de entorno obligatoria en Vercel
Variable obligatoria:
- SMARTLEAD_API_KEY

Uso:
- Se lee en src/lib/smartlead.ts para construir el endpoint autenticado hacia Smartlead.

Comportamiento si falta:
- La exportacion devuelve resultado de error controlado indicando que SMARTLEAD_API_KEY no esta configurada.

Recomendacion de despliegue:
- Configurar SMARTLEAD_API_KEY en Vercel para los entornos que correspondan (Production, Preview, Development si aplica).
- Re-desplegar para asegurar que la variable quede disponible en runtime.

## Flujo completo resumido
1. Usuario envia campaignId y limit desde la UI de exports.
2. API route valida y encola evento en Inngest.
3. Inngest ejecuta el batch en segundo plano.
4. Batch consulta solo leads con email valido y no sincronizados.
5. Se envia lote a Smartlead.
6. Solo con HTTP 200/201 se marcan IDs como sincronizados.

## Estado actual de seguridad funcional
La integracion esta desacoplada de exportaciones existentes:
- No reemplaza ni modifica los endpoints actuales de CSV.
- No altera la logica de Google Sheets ni GoHighLevel.
- Introduce ruta, servicio, job y columnas dedicadas a Smartlead.
