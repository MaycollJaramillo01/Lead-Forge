# Algoritmo de búsqueda por país: Canadá y Reino Unido

**Fecha de medición:** 2026-08-03
**Método:** 18 tareas reales ejecutadas contra la base de producción (9 Canadá,
9 Reino Unido) más consultas directas a Overpass. Ningún número de este
documento es estimado: todos salen de ejecuciones o de consultas verificadas.

---

## 1. Resumen ejecutivo

| | Canadá | Reino Unido |
|---|---|---|
| Leads capturados en la medición | 1.071 | 3.739 |
| Con teléfono E.164 | 428 (40,0%) | 463 (12,4%) |
| Con zona horaria | 1.071 (100%) | 3.739 (100%) |
| **Listos para llamar** | **428 (40,0%)** | **463 (12,4%)** |
| Con sitio web | 275 (25,7%) | 480 (12,8%) |
| Con email | 36 (3,4%) | 86 (2,3%) |
| Con código postal | 158 (14,8%) | 2.074 (55,5%) |
| Señal latina | 0 | 0 |
| Score de oportunidad medio | 58 | 50 |
| Tareas con error | 0 de 9 | 0 de 9 |

**Las tres conclusiones que importan:**

1. **Se encontró y corrigió un fallo grave en Londres.** El mercado más grande
   del Reino Unido devolvía **0 leads** en todas las industrias. Ver sección 5.
2. **Canadá tiene mejor contactabilidad que Reino Unido** (40% contra 12,4% de
   teléfono), pero Reino Unido tiene mucho más volumen bruto por ciudad.
3. **La señal latina es cero en ambos países.** No es un fallo del detector:
   es la realidad de esos mercados. Ver sección 6.

---

## 2. Qué fuentes se activan realmente en cada país

Esto es lo primero que hay que entender, porque cambia todo lo demás:

| Fuente | EE. UU. | Canadá | Reino Unido | Motivo |
|---|---|---|---|---|
| **Overpass (OSM)** | Sí | **Sí** | **Sí** | Única fuente activa fuera de EE. UU. |
| Geoapify | No | No | No | `GEOAPIFY_API_KEY` vacía |
| `structured_data` | Sí | No | No | Su fuente por defecto es San Antonio, TX |
| `chamber_directory` | Sí | No | No | Sus 7 fuentes por defecto son de Reno, NV |
| `license_registry` | No | No | No | Sin fuentes cargadas |
| `business_feed` | No | No | No | Sin fuentes cargadas |
| **Importación masiva CSV** | Florida | **Toronto** | No | Ver sección 7 |

> **Consecuencia directa:** en Canadá y Reino Unido, **todo el descubrimiento en
> vivo depende de una sola fuente**. Si Overpass falla, esos países capturan
> cero. En EE. UU. hay tres caminos alternativos.

---

## 3. Diferencias del algoritmo por país

El pipeline es el mismo (descubrir → filtrar cadenas → deduplicar → auditar →
puntuar → guardar). Lo que cambia por país es la resolución geográfica y la
normalización.

### 3.1. Consulta a Overpass

La diferencia real está en cómo se acota el estado o provincia:

```
EE. UU.  area["ISO3166-1"="US"]["admin_level"="2"]->.country;
         area["ISO3166-2"="US-TX"]["admin_level"="4"]->.st;
         area["name"="Houston"]["boundary"="administrative"](area.st)->.searchArea;

Canadá   area["ISO3166-1"="CA"]["admin_level"="2"]->.country;
         area["ISO3166-2"="CA-ON"]["admin_level"="4"]->.st;      ← igual que EE. UU.
         area["name"="Toronto"]["boundary"="administrative"](area.st)->.searchArea;

R. Unido area["ISO3166-1"="GB"]["admin_level"="2"]->.country;
         area["name"="Greater Manchester"]["boundary"="administrative"]->.st;   ← por NOMBRE
         area["name"="Manchester"]["boundary"="administrative"](area.st)->.searchArea;
```

**Canadá usa código ISO** (`CA-ON`, `CA-QC`, `CA-BC`), igual que EE. UU. Es
preciso y no admite ambigüedad.

**Reino Unido se resuelve por nombre de región**, porque no sigue el esquema
ISO3166-2 en OSM. Esto es más frágil: depende de que el nombre coincida
exactamente con el límite administrativo, y es la causa del fallo de Londres.

### 3.2. Normalización

| | EE. UU. | Canadá | Reino Unido |
|---|---|---|---|
| Código postal | Solo dígitos, 5 | Alfanumérico | Alfanumérico |
| Ejemplo | `77002` → `77002` | `M4M 2R6` → `M4M2R6` | `SW1A 1AA` → `SW1A1AA` |
| Teléfono | `+1` | `+1` | `+44` |
| Ejemplo | `(713) 555-0100` → `+17135550100` | `416-684-9751` → `+14166849751` | `020 7946 0958` → `+442079460958` |

Canadá comparte prefijo `+1` con EE. UU., así que el mismo parser sirve; lo que
cambia es el código postal, que con el criterio estadounidense se destruiría
(`M4M 2R6` quedaría en `426`).

### 3.3. Zona horaria

Es la diferencia de diseño más grande, y determina si un lead puede entrar al
export de llamadas (ese export **exige** zona horaria).

| País | Estrategia | Cobertura medida |
|---|---|---|
| Reino Unido | Un solo huso: siempre `Europe/London` | **100%** |
| Canadá | Provincia de huso único por código; provincias multi-huso por ciudad conocida o coordenadas | **100%** |
| EE. UU. | Mapa por estado + anulaciones por ciudad | 98,1% |

En Canadá, las provincias que cruzan husos (ON, QC, BC, NL, NU) **no se
adivinan** por código de provincia: se resuelven por coordenadas o por una
lista corta de ciudades grandes, y si no alcanza, quedan sin resolver. Es
deliberado: es preferible un lead sin zona horaria a llamar a alguien a las
3 de la mañana.

---

## 4. Rendimiento por ciudad e industria (medido)

Las 18 tareas, ordenadas por leads obtenidos:

| País | Ciudad | Industria | Leads | Tiempo |
|---|---|---|---|---|
| GB | Birmingham | restaurants | 1.627 | 301 s |
| GB | Manchester | restaurants | 1.055 | 197 s |
| GB | Birmingham | beauty | 672 | 124 s |
| CA | Vancouver | beauty | 598 | 161 s |
| CA | Toronto | auto_repair | 334 | 89 s |
| GB | Manchester | beauty | 325 | 102 s |
| CA | Montréal | auto_repair | 112 | 33 s |
| GB | Manchester | auto_repair | 65 | 17 s |
| CA | Toronto | contractors | 27 | 44 s |
| GB | **London** | restaurants / beauty / auto_repair / contractors | **0** | 11–54 s |
| CA | Toronto | restaurants / beauty | 0 | 75–82 s |
| CA | Montréal | restaurants / beauty | 0 | 79–97 s |
| CA | Vancouver | restaurants | 0 | 72 s |

**Los ceros tienen dos causas distintas, y conviene no confundirlas:**

- **Londres: fallo real** (ver sección 5). Se resolvía en 11–54 s porque la
  consulta devolvía área vacía de inmediato.
- **Toronto/Montréal/Vancouver: dedupe correcto.** Tardaron 72–97 s (sí
  consultaron y trajeron datos), pero los negocios ya estaban capturados dentro
  de la ventana de 30 días — en Toronto, por la importación masiva que corría
  en paralelo. Es el comportamiento esperado: no se reimporta lo ya capturado.

### Observación sobre calidad de datos de OSM

Los resultados canadienses incluyen ciudades mal escritas en el propio
OpenStreetMap: `"Vancovuer"`, `"Torono"`, `"Etobicoke, Toronto"`. Son errores
de los datos de origen, no del pipeline, pero fragmentan los conteos por ciudad.

---

## 5. Fallo encontrado y corregido: Londres devolvía cero

**Síntoma:** las 4 tareas de Londres devolvieron 0 leads.

**Diagnóstico (verificado contra Overpass):** no existe ninguna relación
administrativa llamada `"London"` en OpenStreetMap — ni dentro de Greater
London ni en su área geográfica. El límite administrativo se llama
**"Greater London"**. La consulta buscaba una ciudad `"London"` anidada dentro
de la región `"Greater London"`, obtenía área vacía, y devolvía cero.

| Consulta | Resultado |
|---|---|
| Relaciones `["name"="London"]["boundary"="administrative"]` | **0** |
| Restaurantes en el área `"Greater London"` | **6.040** |

**Alcance:** afectaba a toda búsqueda de Londres, incluido el cron diario —
`dailyNiche.ts` tiene a Londres como primer mercado del Reino Unido. Es decir,
**el mercado más grande del país llevaba capturando cero de forma silenciosa.**

**Corrección:** se agregó un mapa de alias de nombre de ciudad a límite real de
OSM (`GB:london → Greater London`) y, cuando la ciudad resuelta coincide con la
región, se busca directamente sobre el área en vez de anidarla dentro de sí
misma. Cubierto por dos tests.

**Verificación end-to-end:** una tarea real de Londres tras el arreglo alcanzó
a guardar **2.522 leads** antes de que la interrumpiéramos por tiempo, de los
cuales **2.401 con teléfono y 2.411 con zona horaria**.

> Nota sobre ese 99,6% de teléfono: el guardado procesa los leads ordenados por
> score, y tener teléfono sube el score. Al interrumpir, lo guardado es la
> franja de mayor calidad. No es la tasa del total de Londres.

**Efecto colateral detectado:** con Londres funcionando, una sola tarea supera
los 7 minutos porque el guardado es secuencial (un `INSERT` por lead). Para
ciudades de este tamaño conviene o subir el paralelismo del guardado, o partir
la búsqueda por distrito.

---

## 6. Búsquedas latinas por país

### Resultado medido

| País | Leads en base | Con señal latina | Porcentaje |
|---|---|---|---|
| EE. UU. | 32.680 | 250 | **0,765%** |
| Canadá | 1.822 | 0 | 0% |
| Reino Unido | 671 | 0 | 0% |

### Cómo funciona el detector

`findLatinoAudienceSignal` busca **evidencia pública de marketing**, en este
orden:

1. **Señal explícita** en el texto público: `latino`, `hispanic`, `se habla
   español`, `hablamos español`.
2. **Contenido en español**: etiquetas OSM `name:es` / `description:es`, o el
   código de idioma dentro de la etiqueta `language`.
3. **Nombre comercial en español**: ~35 términos de oficio y rubro
   (`panadería`, `taller mecánico`, `mudanzas`, `envíos`, `barbería`...),
   exigiendo palabra completa.

**Lo que el detector NO hace, deliberadamente:** inferir origen por apellido.
"García & Sons Construction" **no** se marca. Eso sería perfilamiento por
etnia, y además no es evidencia de que el negocio atienda en español.

### Por qué Canadá da cero

Medido sobre el padrón real de licencias de Toronto (13.482 negocios activos
con teléfono): **5 negocios** con señal genuina. Y sin embargo Toronto tiene
**192.255 latinoamericanos** (censo 2021).

La conclusión honesta: **el detector mide nombres comerciales en español, no
propiedad latina.** Un dueño colombiano en Toronto llama a su taller "Mike's
Auto Repair", no "Taller Mecánico". En Canadá el nombre en español casi no se
usa comercialmente.

Para Montreal es todavía más marcado: la Carta de la Lengua Francesa obliga a
rotulación en francés, así que el detector fallaría por ley lingüística, no por
demografía — **pese a que Montreal es el área con mayor proporción latina de
Canadá (4,0%, contra 3,1% de Toronto)**.

### Recomendación

| Estrategia | Veredicto |
|---|---|
| Latino **en EE. UU.** | Funciona. 250 detecciones, mercados con 19% de población latina |
| Latino **en Canadá** | **No recomendado.** Cruce de dos filtros deja el mercado casi vacío |
| Canadá **sin filtro latino** | Recomendado. ~10.000 contactables solo en Toronto |
| Canadá latino **por geografía** | Alternativa viable: segmentar por barrio/código postal en vez de por nombre, para alcanzar al dueño latino con nombre comercial en inglés |

---

## 7. Importación masiva: solo Canadá tiene fuente

| Ciudad | Portal | Teléfono | Estado |
|---|---|---|---|
| **Toronto** | CKAN | **Sí** | **Cargada.** 159.459 filas, 37.522 vigentes, 24.356 mapeadas, **10.950 listas para llamar** |
| Vancouver | Opendatasoft | No | Verificada, no cargada |
| Montreal | CKAN | No | Verificada, no cargada (54.207 establecimientos) |
| Reino Unido | — | — | **Sin equivalente encontrado** |

Vancouver y Montreal descargan bien pero no traen teléfono ni sitio web: sus
leads irían al balde de "sin contacto", que ya es la mayoría de la base.

---

## 8. Limitaciones y riesgos

1. **Fuente única fuera de EE. UU.** Canadá y Reino Unido dependen solo de
   Overpass. Las 4 fuentes sin API tienen configuración de EE. UU.
2. **Reino Unido resuelve regiones por nombre**, no por código ISO. Londres ya
   se corrigió, pero otras ciudades británicas podrían tener el mismo desajuste
   entre nombre corriente y límite administrativo.
3. **Baja contactabilidad británica.** 12,4% con teléfono contra 40% canadiense.
   Reino Unido aporta volumen, no leads listos para llamar.
4. **Ninguno de los dos está listo para llamar aún.** El export de llamadas
   exige `dnc_status = 'clear'`, y ambos países necesitan su propia depuración:
   Canadá la DNCL del CRTC, Reino Unido el TPS/CTPS. Son distintas de la lista
   estadounidense.
5. **Ciudades grandes tardan demasiado.** Londres supera los 7 minutos por
   guardado secuencial.
6. **Errores tipográficos en OSM** fragmentan los conteos por ciudad.

---

## 9. Próximos pasos sugeridos, por impacto

1. **Volver a correr Londres** ahora que funciona. Solo restaurantes son 6.040.
2. **Contratar depuración DNC** de Canadá y Reino Unido; sin eso ningún lead de
   esos países es llamable, por más que tenga teléfono y zona horaria.
3. **Revisar el resto de ciudades británicas** con el mismo criterio que
   destapó Londres: verificar que cada nombre exista como límite administrativo.
4. **Paralelizar el guardado** o partir por distrito las ciudades grandes.
5. **Sumar fuentes sin API para Canadá y Reino Unido** (cámaras de comercio
   locales), hoy inexistentes fuera de EE. UU.
