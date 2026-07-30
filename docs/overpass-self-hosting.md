# Instancia propia de Overpass

Por qué: `overpass-api.de` y `overpass.kumi.systems` (los endpoints públicos que
usa LeadForge hoy) son de uso justo compartido, sin SLA. Medido en producción
sobre 30 días: 29% de éxito real (127 sin respuesta, 107 timeout HTTP 504, 19
rate-limit HTTP 429, de 358 llamadas). Una instancia propia, dimensionada solo
para las regiones que usamos (EE. UU. + Reino Unido, no el planeta completo),
resuelve esto sin depender de la buena voluntad de un servicio gratuito ajeno.

LeadForge no requiere cambios de código para usarla: `src/lib/providers/overpass.ts`
ya intenta primero `OVERPASS_ENDPOINT` (si está configurada) y cae a las
públicas solo si esa falla. Configurar la variable es todo lo que hace falta
del lado de la app.

## Opción recomendada: Docker + extracto regional

No se necesita el planeta completo (~80 GB de base de datos, hardware de gama
alta). Un extracto de EE. UU. + Reino Unido reduce esto a un tamaño manejable
en un VPS de gama media.

### 1. Servidor

- 8–16 GB de RAM, 4 vCPU, ~150–200 GB de disco SSD (deja margen: los
  extractos combinados de EE. UU. + Reino Unido más el índice de Overpass
  ocupan bastante más que el `.osm.pbf` original).
- Cualquier VPS con Docker sirve (Hetzner, DigitalOcean, Contabo, OVH, un
  servidor propio). El costo típico para esa configuración ronda los
  US$40–80/mes según el proveedor — cotizalo antes de decidir, los precios
  cambian.
- Ubuntu/Debian con Docker y Docker Compose instalados.

### 2. Descargar los extractos

[Geofabrik](https://download.geofabrik.de/) publica extractos regionales
gratuitos de OpenStreetMap, actualizados a diario. Bajá:

- `north-america/us-latest.osm.pbf` (EE. UU. completo — es grande, ~10 GB;
  si solo cubrís algunos estados, Geofabrik también ofrece extractos por
  estado bajo `north-america/us/`, mucho más chicos).
- `europe/great-britain-latest.osm.pbf` (Reino Unido).

Si el volumen de EE. UU. completo es demasiado para el primer intento, arrancá
solo con los estados donde ya hay mercados activos (`src/lib/markets/dailyNiche.ts`)
y ampliá después.

### 3. Levantar el contenedor

Usando la imagen `wiktorn/overpass-api` (la más usada para este caso):

```bash
mkdir -p ~/overpass-data
mv us-latest.osm.pbf great-britain-latest.osm.pbf ~/overpass-data/

docker run -d \
  --name overpass \
  -p 12345:80 \
  -v ~/overpass-data:/db \
  -e OVERPASS_META=no \
  -e OVERPASS_MODE=init \
  -e OVERPASS_PLANET_URL=file:///db/us-latest.osm.pbf \
  -e OVERPASS_RULES_LOAD=10 \
  --restart unless-stopped \
  wiktorn/overpass-api
```

La primera carga ("init") puede tardar varias horas según el tamaño del
extracto — es un proceso de indexado pesado, no un simple import. Revisá
`docker logs -f overpass` para ver el progreso. Para combinar EE. UU. + Reino
Unido en una sola instancia, hay que unir ambos `.osm.pbf` antes de cargarlos
(con `osmium merge`) o correr dos contenedores en puertos distintos y dejar
que LeadForge pruebe uno y caiga al otro solo si hace falta.

### 4. Mantener los datos frescos

OSM cambia todos los días. Sin actualización periódica, la instancia se va
desactualizando (negocios que cierran, abren, cambian de teléfono). La imagen
soporta modo `OVERPASS_MODE=auto` con `osmupdate` para aplicar diffs
incrementales en vez de recargar todo de cero — configurarlo es el paso
siguiente una vez que la carga inicial esté validada.

### 5. Conectarlo a LeadForge

```dotenv
OVERPASS_ENDPOINT="http://<ip-o-dominio-del-servidor>:12345/api/interpreter"
```

Poné esa variable en el entorno de producción real (Vercel u otro host), no
solo en `.env` local — el mismo problema que ya tuvimos con las claves de
Inngest. Las instancias públicas quedan como respaldo automático si la propia
falla (no hace falta sacarlas del código).

## Alternativa: sin gestionar servidor propio

Si administrar un VPS y el proceso de carga/actualización no es algo que
quieras operar vos mismo, la alternativa es contratar un proveedor de datos
geoespaciales que ofrezca cobertura equivalente a lo que hoy da Overpass
(negocios con nombre, categoría, dirección, teléfono) con SLA — por ejemplo
ampliar el uso de Geoapify Places más allá de los 7 rubros que tiene mapeados
hoy, o evaluar un proveedor B2B de datos de negocios. Esto cuesta más por
consulta que un extracto propio, pero elimina el trabajo de operar
infraestructura. No tengo precios actuales de ninguna opción — cotizalas
antes de decidir, dado el volumen que se necesita (cientos de tareas/día).

## Antes de escalar la concurrencia contra la nueva instancia

Repetí la prueba de carga (`npm run` el script en `scripts/stress-scrape-pipeline.ts`,
o `STRESS_TASK_COUNT`/`STRESS_CONCURRENCY` por env) contra la instancia propia
antes de subir `SCRAPE_TASK_CONCURRENCY` por encima de 6 — es la misma
prueba que ya reveló el 55–70% de error contra las instancias públicas, y da
una cifra real de cuánta carga aguanta el servidor elegido antes de
comprometerse a un plan de escalado.
