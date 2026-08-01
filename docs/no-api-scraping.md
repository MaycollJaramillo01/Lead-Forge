# Descubrimiento sin API (bajo desarrollo)

Por qué: el descubrimiento persistente hoy depende de Overpass público y,
opcionalmente, Geoapify — ambos con cuota o disponibilidad fuera de nuestro
control (ver `docs/overpass-self-hosting.md`: 29% de éxito real medido en
producción). Estas cuatro fuentes agregan descubrimiento que no depende de
ninguna API de terceros: leen HTML/XML público directamente, con axios +
cheerio (ya usados por `src/lib/audit`), no una API con cuota o clave.

Las cuatro viven en `src/lib/providers/` junto a Overpass/Geoapify, implementan
la misma interfaz `DiscoveryProvider` y ya están conectadas en
`src/lib/tasks/runner.ts`. **Ninguna hace una sola request hasta que se
configure su variable de entorno** — sin config, `discover()` devuelve `[]`
de inmediato. Eso es lo que "bajo desarrollo" significa en la práctica: el
motor de cada una está completo y probado (`tests/structuredData.test.ts`,
`tests/directoryEngine.test.ts`, `tests/businessFeed.test.ts`), pero no traen
ninguna fuente real precargada — hay que sumarlas por mercado.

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
subtipos como `RoofingContractor`, `Plumber`, `Dentist`...) y, si falta,
microformato `h-card`. Es el estándar que Google usa para rich snippets —
miles de sitios de negocios y directorios ya lo publican.

```
STRUCTURED_DATA_SOURCES=[
  {"url": "https://directorio-ejemplo.com/negocios/acme-roofing"},
  {"sitemapRoot": "https://directorio-ejemplo.com", "city": "Dallas", "state": "TX"}
]
```

- `url`: escrapea esa página puntual.
- `sitemapRoot`: descubre páginas vía `/sitemap.xml` (o índice de sitemaps,
  un nivel de anidamiento) y prioriza URLs que parezcan fichas de negocio
  (`/business/`, `/listing/`, `/member/`, `/company/`, `/directory/`,
  `/vendor/`, `/provider/`); si ninguna matchea, prueba las primeras 25.
- `city`/`state` opcionales: si se indican, la fuente solo corre para tareas
  de esa ubicación.

## 2. Directorios de Cámaras de Comercio (`chamber_directory`)

Muchas cámaras de comercio de ciudades chicas en EE. UU. publican su
directorio de socios en HTML plano (a menudo sobre una plataforma como
ChamberMaster/GrowthZone). Al ser un listado de *socios* de la cámara local,
el sesgo hacia PyMEs independientes ya viene incorporado — una cadena
nacional casi nunca se afilia a la cámara de un pueblo.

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

Ninguna de las cuatro tiene tags estructurados como OSM (`craft=roofer`,
etc.), así que filtran por texto: `industryMatchesText` (en
`src/lib/industry/map.ts`) compara el nombre/categoría/texto del feed contra
el nombre de la industria solicitada y sus `nameHints`. Un lead que no
matchea se descarta en vez de quedar mal etiquetado — mismo criterio que ya
usa Overpass para sus `broadOsm`/`nameHints`.
