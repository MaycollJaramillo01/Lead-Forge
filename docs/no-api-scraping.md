# Descubrimiento sin API

Por qué: el descubrimiento persistente enruta fuentes según mercado y rubro.
OpenStreetMap/Overpass sigue siendo primario en categorías densas; los oficios
de EE. UU. con cobertura débil se consultan primero en cámaras, registros de
establecimientos, directorios estructurados y feeds comerciales configurados,
con Geoapify y OSM como respaldo según disponibilidad. Las cuatro fuentes de
este documento no dependen de una API con cuota o clave: leen HTML/XML público
directamente, con axios + cheerio (ya usados por `src/lib/audit`).

Todos los conectores fallan de forma cerrada respecto a geografía: una tarea
con ciudad, estado o código postal solo acepta resultados que puedan demostrar
esa misma ubicación mediante el registro o el alcance explícito de la fuente.
Una coordenada por sí sola no autoriza persistir resultados de un directorio
sin evidencia textual de localidad.

Las cuatro viven en `src/lib/providers/` junto a Overpass/Geoapify, implementan
la misma interfaz `DiscoveryProvider` y ya están conectadas en
`src/lib/tasks/runner.ts`. Estado real de cada una, no supuesto:

| Fuente | Estado | Qué hace sin ninguna config |
|---|---|---|
| `structured_data` | **Activa** | Escrapea la Cámara de San Antonio (verificada en vivo) para tareas de San Antonio, TX |
| `chamber_directory` | **Activa** | Escrapea 7 categorías reales de la Cámara de Reno-Sparks (roofing, contractors, plumbing, hvac, painting, landscaping, cleaning) para tareas de Reno, NV |
| `license_registry` | Bajo desarrollo | `[]` — no encontramos todavía un buscador de licencias que devuelva resultados HTML con un GET anónimo (Florida/Texas/California resultaron ser descargas de archivo completo, no formularios de búsqueda — ver sección 5) |
| `business_feed` | Bajo desarrollo | `[]` — no verificamos todavía un feed RSS/Atom real de "nuevo socio" |

`STRUCTURED_DATA_SOURCES` y `CHAMBER_DIRECTORY_SOURCES` **suman** fuentes
arriba de esas por defecto, no las reemplazan — no hay forma de desactivar
las fuentes por defecto sin editar el código (`DEFAULT_STRUCTURED_DATA_SOURCES`
en `structuredData.ts`, `DEFAULT_CHAMBER_SOURCES` en `chamberDirectory.ts`).
`license_registry` y `business_feed` siguen sin ninguna fuente precargada:
sin `LICENSE_REGISTRY_SOURCES`/`BUSINESS_FEED_SOURCES`, `discover()` devuelve
`[]` de inmediato para esas dos.

El motor de las cuatro está completo y probado
(`tests/structuredData.test.ts`, `tests/chamberDirectory.test.ts`,
`tests/directoryEngine.test.ts`, `tests/businessFeed.test.ts`).

Hay una quinta forma, `bulkCsv.ts` + `scripts/import-bulk-licenses.ts`
(sección 5), con una forma distinta: no hace requests paginados, descarga un
archivo completo de una vez.

Todo lo de este documento fue investigado y verificado en vivo (no son
supuestos): se probaron URLs reales, se bajó HTML/CSV real de sitios en
producción y se documentan acá los hallazgos exactos, incluyendo lo que NO
funcionó.

Las cuatro comparten `src/lib/providers/scrapeFetch.ts`, que reutiliza las
mismas protecciones que ya existen para auditar sitios de leads:

- SSRF: `assertPublicHttpUrl` / `resolvePublicHttpTarget` (rechaza IPs
  privadas, credenciales en la URL, y fija la resolución DNS por request).
- `robots.txt`: `isFetchAllowed` — si el sitio lo prohíbe, esa página se
  salta, no se fuerza.
- Identificación honesta: header `User-Agent: LeadForgeBot/1.0 (+discovery)`.
- Timeouts, límite de tamaño de respuesta y un delay entre requests al mismo
  sitio (`politeDelay`, ~350ms) para no golpear un directorio ajeno.

Antes de sumar una fuente nueva, revisá el `robots.txt` y los términos de uso
del sitio en cuestión — esto solo automatiza lo que un humano podría copiar a
mano desde una página pública, no evade logins, CAPTCHAs ni paywalls.

## 1. Datos estructurados (`structured_data`)

El único de los cuatro que no depende de selectores CSS a medida: lee
`<script type="application/ld+json">` (schema.org `LocalBusiness` /
subtipos como `RoofingContractor`, `Plumber`, `Dentist`...), **microdata**
(atributos `itemscope`/`itemtype`/`itemprop`) y, si falta todo lo anterior,
microformato `h-card`. Son estándares que Google usa para rich snippets —
miles de sitios de negocios y directorios ya los publican.

**Hallazgo verificado:** los directorios de Cámaras de Comercio sobre
GrowthZone/ChamberMaster (+3.000 cámaras según el propio fabricante, ver
sección 2) publican cada negocio con microdata `LocalBusiness` real:

```html
<div class="card gz-directory-card" itemscope itemtype="http://schema.org/LocalBusiness">
  <h5 itemprop="name">Principle BMW of San Antonio</h5>
  <span itemprop="telephone">(210) 437-3977</span>
  <a itemprop="address" itemscope itemtype="http://schema.org/PostalAddress">
    <span itemprop="streetAddress">153 Treeline Park, Suite 100</span>
    <span itemprop="addressLocality">San Antonio</span>
    <span itemprop="addressRegion">TX</span>
    <span itemprop="postalCode">78209</span>
  </a>
  <a itemprop="sameAs" href="http://www.bmwsa.com/">Visit Website</a>
</div>
```

Esto significa que `structured_data` con una sola `url` por página-resultado
de categoría alcanza *cualquiera* de esas +3.000 cámaras, sin escribir un
selector CSS por sitio (eso es lo que hace `extractMicrodataBusinesses`,
verificado con HTML real de la Cámara de Comercio de San Antonio, que ya está
en `LATINO_CONSTRUCTION_MARKETS`).

### Sembrar una cámara entera con una línea (`chamberHost`)

Es la vía recomendada y la que hace escalable el método. En vez de listar cada
URL de categoría a mano, se da el **host** de la cámara y sus categorías se
descubren solas desde su propio índice:

```
STRUCTURED_DATA_SOURCES=[
  {"chamberHost": "micamara.growthzoneapp.com", "city": "Mi Ciudad", "state": "XX"}
]
```

Verificado en vivo: Michigan West Coast expone 34 categorías, Council Bluffs
19, y la primera categoría probada devolvió 12 negocios — los 12 con teléfono.
Como GrowthZone/ChamberMaster corre +3.000 cámaras con la misma plantilla
(incluidas canadienses), esto es lo que permite salir de depender de una sola
fuente fuera de EE. UU.: cada cámara nueva cuesta una línea, no un desarrollo.

Para encontrar el host de una cámara: buscar su directorio de socios; si la URL
es `algo.growthzoneapp.com`, ese `algo.growthzoneapp.com` es el host. El path
del índice varía (`/member-directory` o `/memberdirectory`) y el código prueba
ambos, así que no hace falta averiguarlo.

San Antonio, Michigan West Coast y Council Bluffs ya vienen por defecto
(`DEFAULT_STRUCTURED_DATA_SOURCES` en el código) — `STRUCTURED_DATA_SOURCES`
suma más encima:

```
STRUCTURED_DATA_SOURCES=[
  {"url": "https://directorio-ejemplo.com/negocios/acme-roofing"},
  {"sitemapRoot": "https://directorio-ejemplo.com", "city": "Dallas", "state": "TX"}
]
```

- `url`: escrapea esa página puntual (para GrowthZone, tiene que ser la
  página de **resultados de una categoría** — `/memberdirectory/Search/...
  ?cid=...` — no el índice `/memberdirectory` de arriba, que solo lista
  categorías, no negocios).
- `sitemapRoot`: descubre páginas vía `/sitemap.xml` (o índice de sitemaps,
  un nivel de anidamiento) y prioriza URLs que parezcan fichas de negocio
  (`/business/`, `/listing/`, `/member/`, `/company/`, `/directory/`,
  `/vendor/`, `/provider/`); si ninguna matchea, prueba las primeras 25.
- `city`/`state` opcionales: si se indican, la fuente solo corre para tareas
  de esa ubicación.

Como el `<a itemprop="url">` de GrowthZone apunta al perfil *dentro* de la
cámara (no al sitio real del negocio), el extractor prioriza `sameAs` sobre
`url`, y descarta cualquier resultado que apunte de vuelta al mismo host de
la página (perfil interno, no sitio externo).

## 2. Directorios de Cámaras de Comercio (`chamber_directory`)

Muchas cámaras de comercio de ciudades chicas en EE. UU. publican su
directorio de socios en HTML plano, a menudo sobre GrowthZone/ChamberMaster
(+3.000 cámaras, según el fabricante). Al ser un listado de *socios* de la
cámara local, el sesgo hacia PyMEs independientes ya viene incorporado — una
cadena nacional casi nunca se afilia a la cámara de un pueblo.

Para GrowthZone específicamente, **`structured_data` (sección 1) es la opción
que menos mantenimiento pide** porque lee microdata en vez de clases CSS.
Usá `chamber_directory` cuando el sitio no publica microdata, o cuando
necesitás la categoría real del `.gz-cat` (GrowthZone la expone solo como
texto plano, sin `itemprop`, así que el extractor de datos estructurados no
la ve).

**Ya viene activa por defecto** con la Cámara de Comercio de Reno-Sparks
(NV) — 7 categorías reales verificadas en vivo: roofing (2 negocios),
contractors (13), plumbing (6), hvac (2), painting (4), landscaping (4),
cleaning (4). `CHAMBER_DIRECTORY_SOURCES` suma más cámaras encima; formato
(selectores reales, misma plantilla GrowthZone que Reno-Sparks y San
Antonio):

```
CHAMBER_DIRECTORY_SOURCES=[{
  "id": "otra-camara-roofing",
  "listUrl": "https://otra-camara-ejemplo.growthzoneapp.com/member-directory/Search/roofing-123456",
  "rowSelector": ".card.gz-directory-card",
  "nameSelector": ".gz-card-title",
  "phoneSelector": "[itemprop=\"telephone\"]",
  "websiteSelector": ".gz-card-website a",
  "addressSelector": "[itemprop=\"streetAddress\"]",
  "citySelector": "[itemprop=\"addressLocality\"]",
  "stateSelector": "[itemprop=\"addressRegion\"]",
  "zipSelector": "[itemprop=\"postalCode\"]",
  "categorySelector": ".gz-card-cat .gz-cat",
  "linkSelector": ".gz-card-title a",
  "city": "Otra Ciudad",
  "state": "XX"
}]
```

`listUrl` tiene que ser la página de resultados de **una** categoría. Para
una cámara GrowthZone nueva: visitá primero su `/member-directory` o
`/memberdirectory` (varía por cámara — algunas usan guion, otras no) y
fijate si cada categoría del índice ya es una página de resultados en sí
misma (como Reno-Sparks: `Search/roofing-684999`, sin parámetros) o si hace
falta un `?cid=` de subcategoría (como San Antonio: categorías amplias tipo
"Automotive & Marine" que a su vez tienen subcategorías con su propio
`cid`).

## 3. Registros públicos de licencias (`license_registry`)

Búsquedas públicas de licencias estatales (contratistas, roofing, HVAC,
plumbing) o de habilitación municipal/condal. A diferencia de OSM, que no
garantiza que un negocio siga activo, una licencia vigente sí lo confirma —
cierra el hueco que el documento de plataforma marca en la sección 12.6
("estado comercial"). Verificá que la búsqueda del organismo devuelva
resultados con un GET anónimo (sin login) antes de configurarla; algunos
portales restringen el uso automatizado en sus términos.

## 4. Feeds de negocios nuevos (`business_feed`)

Monitorea RSS/Atom de "nuevo socio" o "corte de cinta" que muchas cámaras y
diarios locales publican. Es el único de los cuatro pensado para correr
seguido (cron diario, como `runDailyNiche`) en vez de puntualmente: agarra el
negocio en el momento en que recién abrió, antes de que tenga reseñas o
quede desactualizado en cualquier directorio — y un negocio recién inaugurado
nunca es una cadena.

```
BUSINESS_FEED_SOURCES=[
  {"url": "https://camara-ejemplo.com/feed/nuevos-socios.xml", "city": "Dallas", "state": "TX"}
]
```

## 5. Descargas masivas de licencias (`bulkCsv.ts` + `scripts/import-bulk-licenses.ts`)

Mecánicamente distinto a las cuatro anteriores: en vez de paginar un
buscador HTML, baja un archivo CSV completo de una vez. Varios estados
publican el registro completo de licencias como descarga directa, no solo un
buscador — un solo request trae decenas de miles de filas.

**Verificado en vivo, con matices reales:**

- **Florida DBPR** publica extractos gratis por junta/rubro
  (`www2.myfloridalicense.com/{junta}/public-records/`, que linkea a
  `www2.myfloridalicense.com/sto/file_download/extracts/{archivo}.csv`). El
  nombre del archivo **no sigue un patrón adivinable** entre juntas —
  `cosmetology.csv` y `electrical.csv` funcionaron probando directo,
  `contractors.csv`/`construction.csv`/`restaurant.csv`/`plumbing.csv` no (dan
  redirect). Hay que visitar la página pública de cada junta para encontrar
  su link real antes de sumarla a `BULK_SOURCES` en el script.
- **Ojo con el extracto de cosmetología ya cargado como ejemplo:** son
  licencias de **personas** (cosmetólogos, especialistas en uñas — nombre y
  domicilio particular), no de **salones** como negocio. Es una fuente de
  arranque para probar el motor end-to-end, no un listado de leads limpio
  todavía — falta encontrar el extracto a nivel de establecimiento antes de
  usarlo en una campaña real.
- **California DCA** (`dca.ca.gov/data`) confirma tener "Licensee Lists" en
  bulk cubriendo todas las profesiones que regula el estado, pero no
  encontramos el link directo al archivo en esta pasada de investigación.
- **Texas TDLR** tiene un dataset real y actualizado a diario en el Portal de
  Datos Abiertos de Texas (`data.texas.gov`, id `7358-krk7`, formatos
  JSON/CSV/XML vía API Socrata) — pero devolvió **HTTP 403 a toda request**
  desde este sandbox de investigación, probablemente un WAF bloqueando rangos
  de IP de datacenter. No se pudo verificar en vivo; probalo directo desde tu
  despliegue (Vercel) antes de darlo por descartado.
- **Arizona ROC**: no se encontró descarga oficial en bulk, solo el buscador
  web.

### Canadá: Toronto (la mejor fuente masiva verificada)

Toronto publica su padrón de licencias comerciales en su portal CKAN
([open.toronto.ca](https://open.toronto.ca/dataset/municipal-licensing-and-standards-business-licences-and-permits/)),
y a diferencia de los extractos de Florida **incluye teléfono**. Medido sobre
el archivo real (2026-08-02):

| | |
|---|---|
| Filas totales | 159.459 |
| Vigentes (sin fecha de cancelación) | 37.522 |
| Mapeadas a rubros, únicas | 24.356 |
| **Listas para llamar** (E.164 + zona horaria) | **10.950** |

Dos detalles que hacen falta y que salieron probando contra el archivo real:

- `skipWhenFilled: 17` apunta a "Cancel Date". Sin ese filtro entrarían las
  121.937 licencias canceladas.
- `cityState: 9` separa `"TORONTO, ON"` en ciudad y provincia. Sin separarlo
  la provincia queda vacía, no se resuelve la zona horaria, y **ningún lead
  canadiense podría exportarse a llamadas** (ese export exige zona horaria).

Un mismo negocio puede matchear varios rubros ("Alpine Roofing" con licencia
de `PUBLIC GARAGE` cae en roofing y en auto_repair); el script se queda con el
primero para no importarlo dos veces.

### Otras ciudades canadienses: verificadas pero sin contacto

Vancouver ([opendata.vancouver.ca](https://opendata.vancouver.ca/explore/dataset/business-licences/),
separador `;`) y Montreal (54.207 establecimientos alimentarios) publican datos
abiertos que descargan bien, pero **ninguno trae teléfono ni sitio web**: sus
leads caerían en el balde de "sin contacto". Para esas ciudades conviene
Overpass, que sí trae teléfono en parte de los negocios. Por eso no están
cargadas como fuentes masivas.

Correrlo:

```bash
npm run scrape:bulk-import -- --source=toronto-business-licences
```

Cada fuente configurada en `BULK_SOURCES` (dentro del script) crea su propia
fila en `scrape_tasks` para trazabilidad, y los leads pasan por el mismo
pipeline de filtro de cadenas, dedupe, auditoría y scoring que una tarea de
scraping en vivo (`ingestDiscoveredLeads`, exportado de
`src/lib/tasks/runner.ts`).

## Formato común de `DirectorySource` (fuentes 2 y 3)

Ambas comparten el motor genérico de `src/lib/providers/directoryEngine.ts`:
un scraper de listados paginados dirigido por selectores CSS, sin negocios
precargados. Cada fuente es un objeto en el JSON array de
`CHAMBER_DIRECTORY_SOURCES` o `LICENSE_REGISTRY_SOURCES`:

```
{
  "id": "dallas-chamber",
  "listUrl": "https://camaradallas-ejemplo.com/directorio",
  "rowSelector": "tr.member-row",
  "nameSelector": ".member-name",
  "phoneSelector": ".member-phone",
  "websiteSelector": ".member-website a",
  "categorySelector": ".member-category",
  "linkSelector": ".member-name a",
  "nextPageSelector": "a.next-page",
  "maxPages": 3,
  "city": "Dallas",
  "state": "TX"
}
```

`rowSelector` y `nameSelector` son obligatorios; el resto es opcional. Para
armar los selectores de un sitio real: abrir la página del directorio,
inspeccionar el HTML del navegador, y copiar la clase/estructura repetida de
cada fila. `maxPages` tiene un tope duro de 8 sin importar el valor
configurado. `city`/`state` limitan la fuente a tareas de esa ubicación —
omitilos para una fuente sin ubicación fija.

## Filtrado por industria

Ninguna de las cinco tiene tags estructurados como OSM (`craft=roofer`,
etc.), así que todas — incluida la importación bulk — filtran por texto:
`industryMatchesText` (en `src/lib/industry/map.ts`) compara el
nombre/categoría/texto contra el nombre de la industria solicitada y sus
`nameHints`. Un lead que no matchea se descarta en vez de quedar mal
etiquetado — mismo criterio que ya usa Overpass para sus `broadOsm`/
`nameHints`. Si sumás una fuente nueva y los leads no aparecen para la
industria esperada, el motivo casi siempre es este filtro — probá primero si
el texto de categoría/nombre real contiene alguna palabra de `nameHints` (el
caso real que encontramos: "Nail Specialist" no matcheaba `beauty` hasta que
le agregamos `nameHints` con términos de especialidad, no solo "beauty").
