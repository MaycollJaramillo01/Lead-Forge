# Auditoría completa: métodos de captación de leads

**Fecha:** 2026-08-03
**Alcance:** todo el proyecto — 59 módulos de `src/lib`, 19 rutas de API,
10 scripts, 6 funciones de Inngest y los formularios de la interfaz.
**Método:** lectura del código fuente más 18 tareas ejecutadas contra la base
de producción y consultas directas a Overpass. Los porcentajes son medidos, no
estimados.

---

## Actualización 2026-08-18

Lo de abajo sigue siendo válido como radiografía del 3 de agosto, pero estas
cinco cosas cambiaron y contradicen la tabla del resumen:

1. **La captura ya no cae toda en una subcuenta.** El barrido en volumen y el
   nicho diario resolvían `getDefaultWorkspaceId()`, así que los ~2.000
   leads/día iban íntegros a Cluster: medido, 20.461 leads en 7 días contra 2
   de FDS.UK y 0 de MAO AGENCY. Ahora cada subcuenta tiene perfil propio en
   `WORKSPACE_CAPTURE_PROFILES` (Cluster→US, FDS.UK→GB, MAO→ES) y el cron las
   recorre todas: 240 tareas por corrida en vez de 80.

2. **Los oficios rendían cero por diseño, no por un bug de consulta.**
   `craft=roofer` tiene 5.944 objetos en todo el planeta, casi todos en
   Europa. Medido a 90 días: painting 0,3 leads/tarea, roofing 1,1, plumbing
   1,5 — contra restaurants 281 y beauty 68. Se les dio el escape
   `broadOsm` + `nameHints` que ya usaban cleaning y contractors (plumbing en
   Los Ángeles pasó de ~1,5 a 25). **OSM no es fuente de oficios en EE. UU.**

3. **Google Places ya persiste.** Deja de ser solo exploración en vivo, pero
   acotado: únicamente en los rubros que OSM no cubre, solo si la tarea vino
   casi vacía, una consulta por tarea y con tope diario de 30. El cupo son
   1.000 llamadas/mes gratis y gastarlo en restaurants lo agotaba en un día.
   **Hoy no dispara: `GOOGLE_PLACES_API_KEY` está vacía en el `.env`.**

4. **Siete plazas devolvían cero porque su área OSM se llama distinto**
   (Edinburgh→City of Edinburgh, Glasgow→Glasgow City, Nottingham, Leicester,
   Belfast, Valencia→València, Alicante→Alacant / Alicante). Resueltas por
   `OSM_CITY_ALIASES`.

5. **Cero leads con una fuente caída ahora es error, no mercado vacío.** Los
   scrapers sin fuentes configuradas "tienen éxito" devolviendo `[]`, así que
   un 429 de Overpass cerraba la tarea en `completed` con 0 leads. Era
   indistinguible de una plaza sin negocios y nadie la reintentaba.

Sigue pendiente: registros de licencias (0 fuentes; cada padrón necesita
revisión de sus términos antes de habilitarlo) y feeds RSS (0 fuentes).

---

## Índice

1. [Resumen: qué funciona y qué no](#1-resumen-qué-funciona-y-qué-no)
2. [Los 9 métodos de captación, uno por uno](#2-los-9-métodos-de-captación-uno-por-uno)
3. [Cómo se capta en cada país](#3-cómo-se-capta-en-cada-país)
4. [La búsqueda latina: tres mecanismos distintos](#4-la-búsqueda-latina-tres-mecanismos-distintos)
5. [El pipeline: qué le pasa a un lead desde que se descubre](#5-el-pipeline-qué-le-pasa-a-un-lead-desde-que-se-descubre)
6. [Enriquecimiento: cómo se consigue el contacto](#6-enriquecimiento-cómo-se-consigue-el-contacto)
7. [Cómo se dispara cada método](#7-cómo-se-dispara-cada-método)
8. [Huecos y riesgos encontrados](#8-huecos-y-riesgos-encontrados)

---

## 1. Resumen: qué funciona y qué no

| Método | Persiste | EE. UU. | Canadá | R. Unido | Estado real |
|---|---|---|---|---|---|
| **1. Overpass (OSM)** | Sí | Sí | Sí | Sí | **Activo.** Fuente principal en los 3 países |
| **2. Importación masiva CSV** | Sí | Florida | **Toronto** | — | **Activo.** 10.950 llamables en Toronto |
| **3. Datos estructurados** | Sí | Sí | No | No | Activo solo en San Antonio, TX |
| **4. Directorios de cámaras** | Sí | Sí | No | No | Activo solo en Reno, NV |
| **5. Google Places** | **No** | Sí | **No** | Sí | Activo, pero solo exploración en vivo |
| **6. Geoapify** | Sí | — | — | — | **Inactivo:** sin clave configurada |
| **7. Registros de licencias** | Sí | — | — | — | **Inactivo:** sin fuentes cargadas |
| **8. Feeds RSS/Atom** | Sí | — | — | — | **Inactivo:** sin fuentes cargadas |
| **9. Census ZBP** | No | Sí | — | — | Solo densidad de competencia, no da leads |

**Lo esencial en tres frases:**

- De 9 métodos, **4 están realmente activos** y solo **uno (Overpass) funciona
  en los tres países**.
- **Canadá no es seleccionable en la interfaz** (`SearchCountry = "US" | "GB"`)
  ni entra en ningún cron: solo se alcanza por script o llamada directa a la API.
- **La búsqueda latina son tres mecanismos independientes**, y el más potente
  (consultas en español a Google Places) no persiste nada.

---

## 2. Los 9 métodos de captación, uno por uno

### Método 1 — Overpass / OpenStreetMap `src/lib/providers/overpass.ts`

**Qué es:** consulta la base de OpenStreetMap por etiquetas de negocio dentro
de un área administrativa. Es la columna vertebral del sistema.

**Cómo encuentra negocios:** cada industria tiene etiquetas OSM en
`src/lib/industry/map.ts`. Por ejemplo roofing busca `craft=roofer` y
`shop=roofer`; restaurantes busca `amenity=restaurant`, `amenity=fast_food` y
`amenity=cafe`. Consulta nodos, vías y relaciones.

**Etiquetas amplias:** algunas industrias usan `broadOsm` (por ejemplo
`office=company`), que por sí sola no prueba el rubro. Un lead que solo matchea
una etiqueta amplia se conserva **únicamente** si su nombre contiene un término
de `nameHints`. Sin ese filtro, "limpieza" arrastraría cada sede corporativa.

**Datos que trae:** nombre, dirección, ciudad, región, código postal, teléfono,
web, email a veces, coordenadas y todas las etiquetas públicas.

**Resiliencia:** rota por turnos entre 3 instancias públicas
(`overpass-api.de`, `kumi.systems`, `private.coffee`) más
`OVERPASS_ENDPOINT` si está configurada. Reparte la carga en vez de encolar
todo en la primera. Medido: 0 errores en 80 tareas.

**Rendimiento medido:** 6.767 leads en 23 minutos con 80 tareas.

---

### Método 2 — Importación masiva de CSV `src/lib/providers/bulkCsv.ts`

**Qué es:** descarga un padrón oficial completo de licencias en un solo
request, en vez de paginar un buscador. Mecánicamente distinto a todo lo demás.

**Fuentes cargadas:**

| Fuente | País | Filas | Contacto | Nota |
|---|---|---|---|---|
| Toronto (CKAN) | CA | 159.459 | **Teléfono sí** | 37.522 vigentes → **10.950 llamables** |
| Florida DBPR cosmetología | US | — | No | **Son personas, no negocios** |

**Capacidades del motor:** separador configurable (Vancouver usa `;`),
columna "ciudad, provincia" separable, filtro de bajas (`skipWhenFilled`), y
número de licencia como identificador estable.

**Filtro de bajas — importante:** sin él, Toronto importaría las 121.937
licencias canceladas junto a las vigentes.

**Ventaja sobre OSM:** una licencia vigente **confirma que el negocio opera**.
OSM no garantiza eso.

**Verificadas pero NO cargadas:** Vancouver y Montreal descargan bien pero no
traen teléfono ni web — sus leads irían al balde de "sin contacto".

---

### Método 3 — Datos estructurados `src/lib/providers/structuredData.ts`

**Qué es:** lee marcado semántico que los sitios ya publican para Google.
Tres formatos, en orden:

1. **JSON-LD** — `<script type="application/ld+json">` con `LocalBusiness` o
   subtipos (`RoofingContractor`, `Plumber`, `Dentist`...).
2. **Microdata** — atributos `itemscope`/`itemtype`/`itemprop`.
3. **h-card** — microformato, como último recurso.

**Por qué importa el microdata:** los directorios de cámaras de comercio sobre
GrowthZone/ChamberMaster (+3.000 cámaras) lo publican. **Una sola URL semilla
por categoría alcanza cualquiera de esas cámaras sin escribir un selector CSS
por sitio.**

**Detalle fino:** GrowthZone apunta `url` a su propio perfil interno y `sameAs`
al sitio real del negocio. El extractor prioriza `sameAs` y descarta lo que
resuelva al mismo host de la página.

**Fuente por defecto:** Cámara de San Antonio, TX. Solo esa.

---

### Método 4 — Directorios de cámaras `src/lib/providers/chamberDirectory.ts`

**Qué es:** scraping por selectores CSS de listados paginados, sobre el motor
compartido `directoryEngine.ts`.

**Por qué sirve para PyMEs:** un listado de *socios* de la cámara local tiene
el sesgo incorporado — una cadena nacional no se afilia a la cámara de un
pueblo.

**Fuentes por defecto:** Cámara de Reno-Sparks (NV), 7 categorías verificadas
en vivo: roofing (2 negocios), contractors (13), plumbing (6), hvac (2),
painting (4), landscaping (4), cleaning (4).

**Cuándo usar este y no el método 3:** cuando el sitio no publica microdata, o
cuando se necesita la categoría real (`.gz-cat`), que GrowthZone expone como
texto plano sin `itemprop`.

**Límites:** máximo 8 páginas por fuente, pase lo que pase.

---

### Método 5 — Google Places `src/lib/providers/googlePlaces.ts`

**Qué es:** búsqueda de texto en la API de Google Places.

**⚠️ NO PERSISTE.** Es exploración en vivo. Los resultados se muestran y se
descartan; no entran a la base ni a exportaciones. Es una decisión de
cumplimiento: las políticas de Google restringen el almacenamiento.

**Aquí vive la búsqueda latina más agresiva** (ver sección 4).

**Presupuesto:** `BUDGET_GOOGLE_PLACES_MONTHLY`, máximo 3 consultas por
búsqueda.

---

### Método 6 — Geoapify `src/lib/providers/geoapify.ts`

**Estado: inactivo**, `GEOAPIFY_API_KEY` vacía.

Complementa a OSM y además geocodifica ZIP y ciudad a bounding box. Solo tiene
categorías mapeadas para 7 industrias, así que su cobertura sería parcial.

---

### Método 7 — Registros de licencias `src/lib/providers/licenseRegistry.ts`

**Estado: inactivo**, sin fuentes cargadas.

El motor está construido y probado (comparte `directoryEngine` con el método
4). Lo que no se encontró es un buscador de licencias que devuelva resultados
HTML con un GET anónimo: Florida, Texas y California resultaron ser descargas
de archivo completo, que terminaron en el método 2.

---

### Método 8 — Feeds de negocios nuevos `src/lib/providers/businessFeed.ts`

**Estado: inactivo**, sin fuentes cargadas.

Monitorea RSS/Atom de "nuevo socio" o "corte de cinta". Su valor sería captar
al negocio recién abierto, antes de que aparezca en cualquier directorio — y un
negocio recién inaugurado nunca es una cadena.

---

### Método 9 — Census ZBP `src/lib/providers/census.ts`

**No genera leads.** Devuelve cuántos establecimientos de un código NAICS hay
en un ZIP, para medir competencia. Hoy no está conectado al scoring.

---

## 3. Cómo se capta en cada país

### 3.1. Qué se activa en cada uno

| | EE. UU. | Canadá | Reino Unido |
|---|---|---|---|
| Overpass | Sí | Sí | Sí |
| Importación masiva | Florida | **Toronto** | — |
| Datos estructurados | San Antonio | No | No |
| Cámaras | Reno | No | No |
| Google Places (en vivo) | Sí | **No** | Sí |
| **Seleccionable en la interfaz** | Sí | **NO** | Sí |
| **Cron diario** | Sí | **NO** | Sí |
| **Cron de volumen** | Sí | **NO** | No |
| Enriquecimiento de email | Sí | **NO** | **NO** |

> **Canadá está en una situación particular:** el backend lo soporta de punta a
> punta, pero **ningún automatismo lo alcanza y no aparece en la interfaz**.
> Solo se capta por script (`scrape:bulk-import`) o llamada directa a la API.

### 3.2. Resolución geográfica

La diferencia real está en cómo se acota estado o provincia:

```
EE. UU.  area["ISO3166-2"="US-TX"]["admin_level"="4"]->.st;      ← código ISO
Canadá   area["ISO3166-2"="CA-ON"]["admin_level"="4"]->.st;      ← código ISO
R. Unido area["name"="Greater Manchester"]["boundary"="administrative"]->.st;  ← NOMBRE
```

EE. UU. y Canadá usan código ISO: preciso, sin ambigüedad. **Reino Unido se
resuelve por nombre**, porque OSM no le aplica ISO3166-2 — más frágil, y fue la
causa del fallo de Londres (sección 8).

### 3.3. Normalización

| | EE. UU. | Canadá | Reino Unido |
|---|---|---|---|
| Postal | Solo dígitos, 5 | Alfanumérico | Alfanumérico |
| Ejemplo | `77002` → `77002` | `M4M 2R6` → `M4M2R6` | `SW1A 1AA` → `SW1A1AA` |
| Teléfono | `+1` | `+1` | `+44` |

Canadá comparte el `+1` con EE. UU., pero **su código postal con el criterio
estadounidense se destruiría**: `M4M 2R6` quedaría en `426`.

### 3.4. Zona horaria — decide si el lead se puede llamar

El export de llamadas **exige** zona horaria. Sin ella el lead nunca sale.

| País | Estrategia | Cobertura medida |
|---|---|---|
| Reino Unido | Un solo huso: siempre `Europe/London` | 100% |
| Canadá | Provincia de huso único por código; multi-huso por ciudad conocida o coordenadas | 100% |
| EE. UU. | Mapa por estado + anulaciones por ciudad | 98,1% |

En Canadá, las provincias que cruzan husos (ON, QC, BC, NL, NU) **no se
adivinan**: se resuelven por coordenadas o lista corta de ciudades, y si no
alcanza quedan sin resolver. Es preferible un lead sin zona horaria a llamar a
alguien a las 3 de la mañana.

### 3.5. Filtro de cadenas

`src/lib/markets/chains.ts` descarta cadenas por cuatro señales: etiqueta
`brand`/`brand:wikidata` de OSM, lista curada de nombres, dominio corporativo y
número de sucursal en el nombre.

La lista cubre **EE. UU. y Reino Unido**. **No hay cadenas canadienses
específicas** (Tim Hortons, Canadian Tire, Couche-Tard, Jean Coutu...), aunque
la etiqueta `brand` de OSM atrapa a muchas igual.

---

## 4. La búsqueda latina: tres mecanismos distintos

Es importante entender que **no es una sola cosa**, sino tres que operan en
capas separadas.

### Mecanismo 1 — Consultas en español a Google Places (el más agresivo)

`buildLatinoQueries()` en `googlePlaces.ts` **busca activamente en español**.
Para cada industria hay un término traducido:

| Industria | Término de búsqueda |
|---|---|
| roofing | `techadores` |
| plumbing | `plomeros` |
| auto_repair | `mecanicos latinos` |
| beauty | `salones de belleza latinos` |
| dental | `dentistas que hablan espanol` |
| restaurants | `restaurantes latinos` |

Y lanza tres variantes: `"{término} en {ubicación}"`, `"{industria} latino en
{ubicación}"`, `"{industria} hispanic owned in {ubicación}"`. Además fija
`languageCode: "es"`.

**Dos limitaciones grandes:**
1. **No persiste nada** — es exploración en vivo.
2. **Se aplica por defecto a todo país que no sea GB**, así que **Canadá
   heredaría consultas en español**, cosa que probablemente no se quiera (allí
   correspondería inglés o francés).

### Mecanismo 2 — Detección de señal en leads capturados

`findLatinoAudienceSignal()` en `latinoConstruction.ts` examina cada lead
capturado, por **cualquier** proveedor e industria, buscando evidencia pública
en este orden:

1. **Señal explícita:** `latino`, `latina`, `hispanic`, `hispano`,
   `se habla espanol`, `hablamos espanol`.
2. **Contenido en español:** etiquetas `name:es` / `description:es`, o el
   código de idioma dentro de la etiqueta `language`.
3. **Nombre comercial en español:** ~35 términos (`panaderia`, `carniceria`,
   `taller mecanico`, `mudanzas`, `envios`, `barberia`, `joyeria`...), con
   **coincidencia de palabra completa**.

Cuando encuentra algo, lo anexa a la categoría del lead: `Roofing · nombre
comercial en español: techado`.

**Lo que NO hace, por decisión explícita:** inferir origen por apellido.
"García & Sons Construction" **no** se marca. Sería perfilamiento por etnia y
además no prueba que el negocio atienda en español.

### Mecanismo 3 — Priorización de mercados

`LATINO_CONSTRUCTION_MARKETS` lista 12 ciudades de EE. UU. seleccionadas por
tamaño y presencia hispana (censo ACS 2024, tabla B03003): Los Ángeles,
Houston, San Antonio, Phoenix, Dallas, El Paso, Miami, Las Vegas, Fresno,
Riverside, Albuquerque y Chicago. Rota 4 por corrida, cubriendo todas en 9 días.

Para Canadá, `dailyNiche.ts` ordena los mercados por presencia latinoamericana
del censo 2021: **Montreal (4,0%) por encima de Toronto (3,1%)**.

Es priorización de **dónde buscar**, no atribución sobre personas.

### Rendimiento real de la detección

| País | Leads | Con señal | Porcentaje |
|---|---|---|---|
| EE. UU. | 32.680 | 250 | **0,765%** |
| Canadá | 1.822 | 0 | 0% |
| Reino Unido | 671 | 0 | 0% |

**Por qué Canadá da cero:** medido sobre el padrón de Toronto (13.482 negocios
activos con teléfono), solo **5** tienen señal genuina — y Toronto tiene
192.255 latinoamericanos. La conclusión honesta: **el detector mide nombres
comerciales en español, no propiedad latina.** Un dueño colombiano en Toronto
llama a su taller "Mike's Auto Repair".

En Montreal es peor: la Carta de la Lengua Francesa obliga a rotulación en
francés, así que el detector fallaría por ley lingüística — justo donde hay
mayor proporción latina de Canadá.

### Tres falsos positivos corregidos

Encontrados corriendo el detector sobre datos reales de Toronto:

| Problema | Efecto | Corrección |
|---|---|---|
| `spa` es código ISO 639-2 del español, pero se buscaba en el nombre | Todo "Health Spa" marcado como hispanohablante (230 de 317) | El código de idioma solo se busca en la etiqueta `language` |
| Coincidencia por subcadena | "Barberian's Steak House" matcheaba "barberia" | Palabra completa obligatoria |
| `boutique` en la lista de términos | Palabra francesa/inglesa comunísima | Retirada |

Los leads de EE. UU. capturados antes del arreglo conservan la etiqueta
incorrecta hasta que se reprocesen.

---

## 5. El pipeline: qué le pasa a un lead desde que se descubre

`src/lib/tasks/runner.ts`, en orden:

1. **Descubrimiento en paralelo** — Overpass + los proveedores que
   correspondan. Si todos fallan, la tarea da error; si al menos uno responde,
   sigue.
2. **Filtro de cadenas** — se descartan antes de gastar auditoría o cuota.
3. **Señal latina** — se evalúa para **todo** lead, de cualquier país e
   industria.
4. **Normalización** — nombre, teléfono a E.164, web, código postal.
5. **Clave de deduplicación** — `slug(nombre)|postal|últimos7(teléfono)`.
6. **Deduplicación en lote** — ante duplicados gana el de mayor score.
7. **Ventana de 30 días** — se descarta lo capturado recientemente
   (`SCRAPE_DEDUP_DAYS`). **Es la causa de muchos ceros aparentes.**
8. **Auditoría del sitio** — máximo 20 por tarea (tope 50), de a 2 en
   paralelo. Prioriza los que no tienen teléfono, porque de ahí puede salir uno.
9. **Scoring** — oportunidad, encaje web, encaje ads, contactabilidad.
10. **Guardado** — un `INSERT` por lead, ordenado por score.

**Bloqueo:** cada tarea toma un lock de 15 minutos. Si queda huérfana,
`reconcileStuckTasks` la reencola.

---

## 6. Enriquecimiento: cómo se consigue el contacto

Descubrir el negocio es la mitad; la otra es poder contactarlo.

### 6.1. Auditoría del sitio `src/lib/audit/`

Tres fuentes combinadas: **Cheerio** (HTTPS, viewport, formulario, CMS,
tecnologías, redes, y **teléfono publicado**), **PageSpeed** (rendimiento, SEO,
accesibilidad) y **CrUX** (métricas reales de usuarios).

De acá sale una vía de contacto extra: si el lead no traía teléfono pero el
sitio publica uno, se adopta y se marca `phoneSource = "official_website"`.

### 6.2. Email publicado `src/lib/contact/email.ts`

Recorre el sitio buscando correos, con tres profundidades: 4 páginas normal,
7 profundo, 12 exhaustivo. Prueba rutas típicas (`/contact`, `/contacto`,
`/nosotros`, `/free-estimate`, `/privacy-policy`) y **también en español**.

**Gratis, sin API.** Es el camino recomendado antes de gastar créditos.

### 6.3. Hunter `src/lib/providers/hunter.ts`

Busca emails por dominio. Prioriza tomadores de decisión: cargo de
propietario/gerente, con nombre, dirección personal antes que genérica,
verificada. Presupuesto con **reserva atómica**, el único proveedor que no
puede pasarse del tope.

### 6.4. Verificación

Formato + registros MX. Distingue `verified`, `mx_valid`, `risky`, `invalid`.
**Solo `verified` entra a campaña de email.** Un MX válido no prueba que el
buzón exista.

> **Hueco:** el script de enriquecimiento de email filtra
> `COALESCE(country,'US') = 'US'`. **Canadá y Reino Unido quedan excluidos.**

---

## 7. Cómo se dispara cada método

| Disparador | Qué hace | Países |
|---|---|---|
| Formulario "Búsqueda general" | Una tarea por ciudad/industria | US, GB |
| Formulario "Lotes rápidos" | Varias industrias sobre una ubicación | US, GB |
| Formulario "Nicho del día" | La industria rotativa del día | US, GB |
| Formulario "Google Places" | Exploración en vivo, no persiste | US, GB |
| **Cron diario** (00:00 UTC) | Nicho diario + captura en volumen | US, GB |
| `npm run leads:volume-batch` | 80 combinaciones ciudad×industria | US |
| `npm run scrape:bulk-import` | Descarga un padrón completo | US, **CA** |
| `npm run sweep:latino-construction` | Construcción en 4 mercados latinos | US |
| `npm run leads:public-email-lot` | Busca emails en sitios oficiales | US |

**El cron diario es una sola función de Inngest** que hace nicho + volumen en
pasos separados. No son dos funciones porque **el plan admite 5 y la validación
es todo-o-nada**: una sexta rompe la sincronización completa y deja de
procesarse hasta el scraping normal.

---

## 8. Huecos y riesgos encontrados

### Críticos

1. **Canadá es inalcanzable desde la interfaz.** `SearchCountry = "US" | "GB"`
   en `campaign-workspace.tsx`. El backend lo soporta entero, pero el usuario
   no puede elegirlo. Tampoco entra en ningún cron. *Impacto: los 10.950
   llamables de Toronto solo se consiguen por línea de comandos.*

2. **Fuente única fuera de EE. UU.** Canadá y Reino Unido dependen solo de
   Overpass. Si cae, capturan cero. EE. UU. tiene tres caminos alternativos.

3. **Enriquecimiento de email solo para EE. UU.** El filtro
   `COALESCE(country,'US') = 'US'` excluye a Canadá y Reino Unido. Sus leads
   con web nunca reciben email, así que **no pueden entrar a campaña de email**.

4. **Ni Canadá ni Reino Unido pueden llamar.** El export exige
   `dnc_status = 'clear'` y cada país necesita su depuración: la DNCL del CRTC
   y el TPS/CTPS británico. Distintas de la lista estadounidense.

### Importantes

5. **Londres devolvía cero** (ya corregido). No existe relación
   `"London"` en OSM; el límite se llama "Greater London". Afectaba también al
   cron diario. Verificado: 0 relaciones contra 6.040 restaurantes en el área
   correcta.

6. **Reino Unido resuelve regiones por nombre**, no por ISO. Otras ciudades
   podrían tener el mismo desajuste que tuvo Londres.

7. **Google Places usa consultas en español para Canadá.** La condición es
   `country === "GB" ? inglés : español`, así que CA cae en la rama latina.

8. **Sin cadenas canadienses en el filtro.** Tim Hortons, Canadian Tire y
   compañía no están en la lista curada.

9. **Ciudades grandes tardan demasiado.** Londres supera 7 minutos por guardado
   secuencial.

10. **Baja contactabilidad británica:** 12,4% con teléfono contra 40% canadiense.

### Menores

11. **Errores tipográficos en OSM** (`"Vancovuer"`, `"Torono"`) fragmentan
    conteos por ciudad.
12. **Census ZBP sin conectar** al scoring.
13. **Florida cosmetología son personas**, no establecimientos.
14. **Leads de EE. UU. con categoría mal anotada** por los falsos positivos del
    detector, hasta que se reprocesen.

---

## 9. Recomendaciones por impacto

| # | Acción | Estado |
|---|---|---|
| 1 | Contratar depuración DNC de CA y GB | Pendiente (decisión de negocio) |
| 2 | Agregar Canadá a la interfaz y a los crons | Pendiente |
| 3 | ~~Quitar el filtro `country='US'` del enriquecimiento~~ **Rehecho con marco legal** (ver 10.1) | **Implementado** |
| 4 | Volver a correr Londres | Pendiente (una corrida) |
| 5 | ~~Revisar ciudades británicas~~ **Reemplazado por guardia sistémica** (ver 10.4) | **Implementado** |
| 6 | Sumar fuentes sin API para CA y GB | Pendiente |
| 7 | Corregir el idioma de Google Places para CA | Pendiente |
| 8 | Sumar cadenas canadienses al filtro | Pendiente |
| 9 | Paralelizar el guardado | Pendiente |
| 10 | Reprocesar los leads con categoría mal anotada | Pendiente |

---

## 10. Revisión posterior: fallas que esta auditoría no vio o subestimó

Una revisión externa señaló seis fallas del documento original. Todas se
verificaron reales, y las que eran de código quedaron implementadas.

### 10.1. Asimetría legal del email — la recomendación #3 era peligrosa ✅ implementado

Tal como estaba redactada ("quitar el filtro `country='US'`"), la
recomendación metía al sistema en CASL (multas de hasta CAD 10M por
infracción para organizaciones) y en PECR sin ninguna base.

**Lo implementado** (`src/lib/outreach/emailCompliance.ts`):

| País | Régimen | Regla codificada |
|---|---|---|
| US | CAN-SPAM (opt-out) | Elegible; baja funcional y remitente identificado son obligación de la plataforma de envío |
| CA | CASL (consentimiento) | Solo emails con `email_source_url` — publicación visible, CASL s.10(9)(b). **Emails de Hunter quedan excluidos**: una dirección derivada de terceros no cumple esa vía |
| GB | PECR + UK GDPR | **Bloqueado por defecto**: los sole traders cuentan como personas y no podemos distinguirlos. `EMAIL_COMPLIANCE_ALLOW_GB=true` lo habilita cuando el operador defina su criterio |
| ES | LSSI-CE art. 21 + RGPD | **Bloqueado por defecto**, el régimen más duro: el correo comercial no solicitado exige consentimiento previo expreso o relación contractual previa, y no existe la vía "corporate subscriber" británica. `EMAIL_COMPLIANCE_ALLOW_ES=true` lo habilita y aun así exige `email_source_url`. El canal por defecto en España es la llamada |

La regla se aplica en el export de campaña, en el panel (nuevo bloqueador
"Sin base legal de email (CASL/PECR)") y el enriquecimiento se extendió a
CA/GB (`--country=CA|GB`) porque recolectar un email publicado es lícito — la
barrera está en el envío, y lo que este flujo produce (`email_source_url`) es
exactamente la evidencia que la vía CASL exige.

### 10.2. Protección de datos del almacenamiento ✅ implementado en parte

- **Florida recalificada de "menor" a crítica y retirada**: era un padrón de
  personas físicas licenciadas con domicilio particular — el pasivo de datos
  personales más claro de toda la base. Verificado que nunca se importó
  (0 filas) y eliminada de las fuentes.
- `docs/data-retention.md` ahora documenta el marco por jurisdicción, la
  exclusión de padrones de personas, y la obligación ODbL (atribución, y
  share-alike si alguna vez se distribuye una base derivada).
- **Pendiente de negocio:** procedimiento formal de acceso/supresión
  (PIPEDA / UK GDPR) antes de campañas en CA/GB.

### 10.3. La clave de dedupe colisionaba donde los datos son más pobres ✅ implementado

`slug(nombre)|postal|últimos7(teléfono)` sin postal ni teléfono degeneraba a
solo-nombre: dos "The Red Lion" reales en ciudades distintas producían la
misma clave y uno se descartaba en silencio — y GB tiene 44,5% sin postal y
87,6% sin teléfono. Ahora, solo en ese caso, el segmento medio pasa a ser la
ciudad (`c:<slug>`); las claves con postal o teléfono no cambian, así que no
se invalida nada de lo existente.

**Y el problema inverso:** la ventana de 30 días tiraba recapturas que traían
más datos. Ahora una recaptura que aporta teléfono, web o email que el
registro guardado no tiene **se conserva y se fusiona** (el upsert ya hacía
COALESCE; solo se descartaba antes de llegar).

### 10.4. Guardia contra el próximo Londres ✅ implementado

El cero silencioso es una clase de bug, no un caso aislado. Dos guardias:

1. **Sonda de área**: cuando una búsqueda por ciudad devuelve cero, se
   verifica con una consulta mínima si el límite administrativo existe. Si no
   existe, la tarea **falla con error explícito** en vez de completarse con
   cero. Verificado en vivo: Toronto → área encontrada; ciudad inventada →
   error.
2. **Alerta de mercado en cero**: el panel avisa cuando un mercado que antes
   producía leads devolvió cero en todas sus tareas de 24 h.

### 10.5. El cuello británico es el throughput de enriquecimiento ✅ implementado

El diagnóstico "GB aporta volumen, no llamables" era incompleto: ese volumen
es convertible, pero la auditoría de captura (20 por tarea) corría dos órdenes
de magnitud detrás — Birmingham: 1.627 leads, 1,2% auditado.

**Lo implementado:** `npm run leads:backfill-phones` audita sitios de leads
con web y sin teléfono, adopta el teléfono publicado y resuelve zona horaria.
**Medido en vivo sobre GB: 6 teléfonos recuperados de 25 sitios (24%).**
Proyectado sobre los 480 leads británicos con web: ~115 llamables nuevos.

### 10.6. La dependencia de Overpass es más profunda que "caídas" — pendiente

Rotar 3 instancias públicas cubre caídas, pero las tres sirven el mismo
dataset (no cubre huecos de datos) y correr lotes comerciales de 80 tareas
sobre infraestructura gratuita ajena puede terminar en bloqueo por fair-use.
El fix es auto-hostear con extractos por país (US+CA+GB) —
`docs/overpass-self-hosting.md` tiene la guía, actualizada con la variante
económica (Oracle ARM) y sus dos trampas verificadas.

### 10.8. Mejoras de segunda ronda ✅ implementadas

Tres mejoras estratégicas más allá de las 10 originales:

**Escalar el motor de cámaras** (respuesta a "fuente única fuera de EE. UU.").
El cuello no era el motor sino las fuentes: había una sola cámara sembrada.
Ahora `structuredData` acepta un seed de tipo `chamberHost` que **descubre
solo las categorías** de esa cámara desde su índice. Sembrar una cámara pasó
de listar decenas de URLs a escribir un nombre de host. Verificado en vivo:
Michigan West Coast 34 categorías, Council Bluffs 19, primera categoría con 12
negocios y 12 teléfonos. Con +3.000 cámaras sobre la misma plantilla —
canadienses incluidas— este es el camino real para dejar de depender solo de
Overpass fuera de EE. UU.

**Desacoplar el enriquecimiento** (`src/lib/enrichment/phoneBackfill.ts`). La
recuperación de teléfonos dejó de ser un script manual y corre como paso del
cron diario de enriquecimiento, con `PHONE_BACKFILL_DAILY_LIMIT`. El script
manual quedó como atajo y comparte el mismo módulo, así que no hay dos
implementaciones. Esto convierte el stock británico ya capturado en llamables
sin capturar un lead más — medido: 24% de los sitios auditados devuelven
teléfono. No es función Inngest propia por el tope de 5 del plan.

**Señal latina v2 con evidencia del sitio** (`detectSpanishSignal`). La
auditoría ya descargaba el sitio; ahora detecta `lang="es"`, `hreflang`,
`og:locale` y secciones `/es/` propias. Atrapa el caso que el documento
admitía perder: el negocio de dueño latino con nombre en inglés y web
bilingüe. Solo mira marcado explícito de idioma — no adivina por palabras
sueltas, que reintroduciría los falsos positivos ya corregidos. Verificado
contra sitios reales: Telemundo y gob.mx por `lang`, **Home Depot por
`hreflang`** (justo el caso "nombre en inglés, web bilingüe"), y BBC sin
falso positivo.

### 10.9. Lo que sigue pendiente de esa lista

- **Importación masiva como método de primera clase**: cacería sistemática de
  portales CKAN/Socrata/Opendatasoft con columna de teléfono (Chicago,
  Seattle, estado de Washington). El motor ya está; faltan las fuentes.
- **Equivalentes británicos parciales**: Companies House (bulk gratuito,
  confirma operación, códigos SIC) y la API de Food Hygiene Ratings de la FSA.
  Ninguna trae teléfono — eso lo cubre el backfill de arriba.
- **Cerrar el lazo del scoring con resultados reales** (contactado, rebotado,
  convertido por fuente/mercado/industria). Es la única mejora que compone
  valor con el tiempo, y hoy el score es estático y el Census ZBP sigue
  huérfano.
- **INSERT por lotes** en vez de uno por lead.

### 10.7. Pregunta estratégica abierta: ¿franquiciado = cadena?

El filtro de cadenas descarta franquiciados. Un franquiciado mono-local de
marca chica es dueño de PyME y compra marketing local; para una agencia puede
ser exactamente el prospecto correcto. **Decisión de negocio pendiente:** si
"cadena" debe excluir franquicia de una sola sede. El costo de cambiarlo es
bajo (la señal `brand` de OSM distingue marca de sucursal única con el
conteo de sucursales del name-suggestion-index, pero exige definir el umbral).
