# LeadForge

## Descripción integral de la plataforma, fuentes de datos, alcance y plan de mejora

**Documento para cliente**<br>
**Fecha de revisión técnica:** 30 de julio de 2026<br>
**Estado evaluado:** código actual de la plataforma<br>
**Clasificación de madurez:** MVP avanzado / piloto controlado previo a operación a escala

---

## 1. Resumen ejecutivo

LeadForge es una plataforma privada de inteligencia comercial B2B orientada a encontrar pequeñas y medianas empresas locales, organizar la información pública disponible y priorizar aquellas que muestran una necesidad digital observable.

La plataforma no se limita a recopilar negocios. Su valor principal consiste en convertir datos dispersos en oportunidades comerciales ordenadas:

1. descubre negocios por industria y ubicación;
2. normaliza y elimina duplicados;
3. descarta cadenas nacionales para concentrarse en empresas locales;
4. revisa señales públicas del sitio web;
5. calcula indicadores transparentes de oportunidad, necesidad digital y contactabilidad;
6. permite enriquecer y verificar datos de contacto;
7. organiza los leads para campañas de email o llamadas;
8. conserva trazabilidad sobre la fuente, la búsqueda y las exportaciones realizadas.

LeadForge está diseñada para uso interno por personal autorizado. No determina si una empresa comprará un servicio, no infiere características protegidas de sus propietarios y no sustituye la revisión humana ni la validación legal previa a una campaña.

### Evaluación general

La base técnica es sólida para investigación comercial y pilotos controlados: compila correctamente, cuenta con pruebas automatizadas, control de acceso, procesamiento en segundo plano, deduplicación, trazabilidad y controles de cuota.

Antes de utilizarla para campañas de gran volumen deben completarse los componentes operativos externos: infraestructura estable de búsqueda, configuración de producción, proveedor DNC, entregabilidad de correo, bajas y supresiones, monitoreo y validación final de los flujos de Smartlead.

---

## 2. Problema que resuelve

La prospección local normalmente exige consultar directorios, revisar sitios web, copiar teléfonos, identificar correos, ordenar listas y decidir manualmente qué negocio contactar primero. Esto consume tiempo y produce datos duplicados, incompletos o sin una justificación comercial clara.

LeadForge centraliza ese trabajo y responde cuatro preguntas:

- **¿Qué negocios existen en el mercado y nicho seleccionado?**
- **¿Cuáles muestran una necesidad digital verificable?**
- **¿Cuáles tienen una vía pública y utilizable de contacto?**
- **¿Qué servicio parece tener mejor encaje: sitio web, optimización o publicidad?**

La plataforma prioriza señales observables, como ausencia de sitio web, sitio inaccesible o lento, falta de HTTPS, problemas de adaptación móvil, tecnologías básicas, ausencia de formulario de contacto, teléfono disponible y email verificado.

---

## 3. Usuarios y control de acceso

LeadForge funciona como una aplicación privada:

- el acceso se realiza con usuario y contraseña;
- las contraseñas se almacenan mediante hash seguro, no en texto plano;
- un usuario debe estar aprobado para entrar;
- existen roles `admin` y `user`;
- la aprobación y el rol se vuelven a validar contra la base de datos durante la sesión;
- un administrador puede aprobar, bloquear y cambiar permisos de usuarios;
- los intentos de acceso quedan registrados para auditoría;
- después de varios intentos fallidos recientes se bloquea temporalmente el acceso asociado al email o la IP.

La arquitectura actual es de una sola organización o instancia. No existe todavía separación multicliente por empresa, organización o tenant.

---

## 4. Módulos de la plataforma

### 4.1. Panel de resumen

Presenta una vista ejecutiva de la operación:

- total de leads;
- leads captados durante las últimas 24 horas;
- tareas completadas;
- tareas en cola o ejecución;
- distribución de leads por nicho;
- actividad de los últimos siete días;
- últimas búsquedas y acceso directo a sus resultados.

### 4.2. Búsqueda de empresas y campañas

La plataforma ofrece varios flujos:

#### Mejor oportunidad

Ejecuta dos procesos paralelos:

- una consulta en vivo a Google Places para exploración visual;
- una búsqueda persistente independiente mediante OpenStreetMap/Overpass y, cuando está configurado, Geoapify.

Los datos de Google Places se muestran de forma transitoria y no se incorporan a la base de leads. La búsqueda persistente conserva únicamente datos provenientes de fuentes autorizadas para ese uso.

#### Búsqueda general

Permite elegir:

- industria;
- país;
- ciudad;
- estado o región;
- ZIP o código postal;
- radio de búsqueda cuando aplica.

Actualmente se admiten Estados Unidos y Reino Unido.

#### Nicho del día

Selecciona industrias y mercados de forma rotativa. También existe una ejecución automática diaria para Estados Unidos y Reino Unido.

#### Lotes rápidos

Permite lanzar varias búsquedas persistentes sobre una misma ubicación, inicialmente para:

- cleaning;
- roofing;
- construcción;
- landscaping.

#### Historial

Muestra las últimas búsquedas, su fuente, estado, cantidad de leads, fecha y acceso al CSV o a la lista resultante.

### 4.3. Base de leads

La base permite revisar oportunidades en tabla o tarjetas y aplicar filtros por:

- categoría o industria;
- ubicación, estado y ZIP;
- presencia o ausencia de sitio web;
- presencia o ausencia de SSL;
- pain score;
- velocidad del sitio;
- prioridad;
- servicio recomendado;
- canal disponible: email, llamada, ambos o ninguno;
- búsqueda de origen.

También permite ordenar, paginar y exportar el resultado filtrado.

### 4.4. Ficha individual del lead

Cada negocio puede mostrar:

- nombre, ubicación, categoría y fuente;
- teléfono, email, responsable y cargo cuando están disponibles;
- sitio web y redes sociales detectadas;
- PageSpeed, SSL, CMS y tecnologías;
- señales de necesidad digital;
- opportunity score, website fit, ads fit y contactabilidad;
- servicio recomendado;
- estado de enriquecimiento;
- estado DNC;
- zona horaria;
- procedencia de la búsqueda y fecha de captura.

Desde la ficha es posible:

- volver a analizar el sitio;
- buscar un correo publicado en el sitio oficial;
- abrir el sitio web;
- generar un enlace `wa.me`;
- generar con IA un brief previo a una llamada;
- iniciar una llamada solo cuando el lead cumple las condiciones interactivas de preparación.

### 4.5. Mercados

Incluye un conjunto inicial de mercados prioritarios de Estados Unidos. La lista base fue definida con referencia a tamaño urbano y datos agregados de presencia hispana o latina del ACS 2024, tabla B03003.

Esta información se utiliza para priorizar mercados, no para atribuir identidad u origen a una persona o propietario. Cuando la plataforma ya dispone de historial, las recomendaciones se reordenan con evidencia propia:

- cantidad de leads;
- negocios sin sitio web;
- negocios con teléfono;
- leads con score alto;
- captación reciente;
- rendimiento histórico de las búsquedas.

### 4.6. Enriquecimiento

Existen dos niveles:

#### Enriquecimiento del sitio

Revisa rendimiento, seguridad, tecnología, redes sociales y señales de dolor digital.

#### Enriquecimiento de contacto

Puede:

- localizar emails publicados en el sitio oficial;
- consultar Hunter por dominio;
- priorizar contactos con nombre, cargo y señales de decisión;
- validar formato y registros MX;
- distinguir entre `verified`, `mx_valid`, `risky`, `invalid` y `unverified`;
- reintentar errores temporales;
- detener el lote cuando se agota el presupuesto configurado.

La existencia de registros MX no prueba por sí sola que el buzón individual exista. Para campañas de email, la exportación exige estado de buzón `verified`.

### 4.7. Exportaciones y coordinación de outreach

La plataforma genera cuatro salidas:

- **Email verificado:** para herramientas como Instantly o Smartlead.
- **Depuración DNC:** lista de teléfonos en formato E.164 para un proveedor autorizado.
- **Llamadas listas:** únicamente teléfonos válidos, zona horaria resuelta y DNC en estado `clear`.
- **Exportación analítica:** conjunto amplio de campos para análisis, sin reservar el lead para contacto.

Cuando una exportación de campaña reserva un lead, queda asociado a un batch y a un canal. Esto evita que el mismo prospecto sea descargado simultáneamente para email y llamadas. Un administrador puede liberar el batch o marcarlo como contactado.

El CSV incluye protección contra fórmulas maliciosas al abrirse en Excel u otras hojas de cálculo.

### 4.8. Smartlead

Existe una integración para enviar leads por lotes a una campaña de Smartlead. El proceso:

- se ejecuta en segundo plano;
- limita la concurrencia;
- evita volver a sincronizar registros ya confirmados;
- solo marca un lead como sincronizado después de una respuesta HTTP exitosa del proveedor.

Esta integración requiere un ajuste adicional antes de producción, descrito en la sección de limitaciones.

### 4.9. Administración

El panel administrativo permite:

- aprobar o bloquear usuarios;
- asignar roles;
- revisar intentos recientes de acceso;
- comprobar conectividad básica con la base de datos;
- consultar uso de proveedores durante las últimas 24 horas;
- limitar operaciones sensibles a administradores.

---

## 5. Flujo de datos de extremo a extremo

```text
Usuario autorizado
    ↓
Crea una búsqueda por industria y ubicación
    ↓
Se valida la solicitud y se crea una tarea
    ↓
Inngest procesa la tarea en segundo plano
    ↓
OpenStreetMap/Overpass + Geoapify opcional
    ↓
Normalización + exclusión de cadenas + deduplicación
    ↓
Auditoría limitada de sitios web
    ↓
Scoring de oportunidad y contactabilidad
    ↓
Persistencia en Neon PostgreSQL + snapshot de la búsqueda
    ↓
Revisión, enriquecimiento, filtros y exportación
    ↓
Reserva por canal + campaña externa controlada
```

Las tareas usan locks para evitar ejecuciones dobles. Si una tarea queda huérfana, un reconciliador periódico intenta volver a encolarla; después de alcanzar el máximo de intentos se marca como error para revisión.

---

## 6. Fuentes de datos

### 6.1. Fuentes activas o disponibles

| Fuente | Datos obtenidos | Uso en LeadForge | Persistencia | Estado |
|---|---|---|---|---|
| **OpenStreetMap mediante Overpass** | Nombre comercial, categoría, dirección, ciudad, región, código postal, teléfono, web, email, coordenadas y etiquetas públicas | Descubrimiento principal de negocios | Sí | Activa y principal |
| **Geoapify Geocoding / Places** | Delimitación de ZIP y negocios geolocalizados | Complemento de OpenStreetMap en búsquedas acotadas | Sí, según el plan configurado | Opcional |
| **Google Places API (New)** | Negocios, dirección, teléfono, sitio, estado operativo, coordenadas y enlace de Google Maps | Exploración en vivo y comparación visual | No; respuesta transitoria | Opcional |
| **Sitio web oficial del negocio** | HTTPS, estado HTTP, viewport móvil, formulario, CMS, tecnologías, redes sociales, teléfono y emails publicados | Auditoría digital y contacto con evidencia pública | Sí, como señales y fuente de evidencia | Activa |
| **Google PageSpeed Insights** | Rendimiento móvil, SEO, accesibilidad, LCP, CLS, TBT y otras métricas | Scoring y diagnóstico técnico | Sí, en el resultado de auditoría | Opcional por clave/cuota |
| **Chrome UX Report (CrUX)** | Métricas agregadas de experiencia real | Evidencia de rendimiento y visibilidad de origen | Sí, como métricas agregadas | Opcional por clave y disponibilidad |
| **Hunter Domain Search** | Emails asociados a un dominio, nombre, cargo, confianza y estado del proveedor | Enriquecimiento de contactos | Sí | Opcional y sujeto a créditos |
| **DNS público** | Registros MX del dominio del email | Validación técnica mínima | Sí, como estado | Activa |
| **U.S. Census ACS 2024, B03003** | Datos demográficos agregados | Referencia para la lista inicial de mercados | Lista base preparada previamente | Referencia operativa |
| **NVIDIA / Nemotron** | No aporta nuevos negocios; genera texto a partir de señales existentes | Brief de llamada asistido por IA | La respuesta se devuelve en vivo | Opcional |
| **Proveedor DNC externo** | Estado `clear`, `matched` o `error` por teléfono | Bloqueo o habilitación de llamadas | Sí, mediante importación | Pendiente de contratar/integrar |

### 6.2. Integraciones preparadas pero no activas en el flujo principal

- Existe un adaptador para **U.S. Census ZIP Business Patterns 2022**, capaz de obtener densidad de establecimientos por ZIP y código NAICS. Actualmente no está conectado al scoring ni a la recomendación de mercados en producción.
- **Yelp Places** está deshabilitado para prospección comercial. Sus datos no se persisten ni se exportan.
- **WhatsApp `wa.me`** se utiliza únicamente para construir un enlace de conversación. No confirma que el número esté registrado en WhatsApp.
- **Smartlead** es un destino de datos, no una fuente de descubrimiento.

### 6.3. Referencias oficiales

- [OpenStreetMap: copyright, atribución y licencia ODbL](https://www.openstreetmap.org/copyright)
- [Google Places: políticas, atribución y restricciones de almacenamiento](https://developers.google.com/maps/documentation/places/web-service/policies)
- [Geoapify: términos y requisitos de atribución](https://www.geoapify.com/terms-and-conditions/)
- [Hunter API: Domain Search](https://hunter.io/api-documentation)
- [PageSpeed Insights API](https://developers.google.com/speed/docs/insights/rest/v5/pagespeedapi/runpagespeed)
- [Chrome UX Report API](https://developer.chrome.com/docs/crux/api)
- [U.S. Census: American Community Survey mediante API](https://www.census.gov/programs-surveys/acs/data/data-via-api.html)
- [U.S. Census Data API User Guide](https://www.census.gov/data/developers/guidance/api-user-guide.html)

Las condiciones comerciales, licencias y políticas de cada proveedor deben revisarse periódicamente. Esta sección es un resumen técnico, no asesoría legal.

---

## 7. Normalización, deduplicación y calidad

Antes de almacenar un lead, LeadForge:

- normaliza nombre, teléfono, sitio y código postal;
- convierte teléfonos válidos a E.164;
- construye una clave de deduplicación;
- conserva la mejor coincidencia de cada lote;
- excluye negocios capturados recientemente durante una ventana configurable, de 30 días por defecto;
- descarta cadenas nacionales conocidas;
- prioriza negocios independientes;
- puede exigir nombre y teléfono para búsquedas orientadas a contacto.

La relación entre tarea y lead conserva un snapshot del nombre, teléfono, fuente y fecha de captura. Esto impide que un CSV histórico cambie silenciosamente cuando el registro compartido se enriquece después.

---

## 8. Modelo de priorización

LeadForge utiliza dos familias de indicadores.

### 8.1. Opportunity score

Combina:

- **necesidad de sitio web:** ausencia, inaccesibilidad, lentitud, falta de adaptación móvil, falta de HTTPS, constructor básico, ausencia de formulario y baja presencia en CrUX;
- **fit para publicidad:** existencia de una vía de conversión, contactabilidad, industria y señales de competencia;
- **contactabilidad:** teléfono, email, dirección y sitio disponible.

El score final pondera aproximadamente 70% el mejor encaje comercial y 30% la contactabilidad. Un negocio sin una vía utilizable de contacto queda limitado por debajo del umbral de venta.

Clasificación:

- `hot`: 70 a 100;
- `warm`: 50 a 69;
- `cold`: 0 a 49.

### 8.2. Pain score

Resume la intensidad de problemas digitales observados, por ejemplo:

- no tener sitio web;
- baja velocidad;
- ausencia de SSL;
- tecnología obsoleta o básica;
- falta de CMS;
- ausencia de redes detectables;
- dificultad para localizar un contacto;
- reputación o volumen de reseñas cuando esos datos existen.

Clasificación:

- `critical`: 70 a 100;
- `high`: 50 a 69;
- `medium`: 30 a 49;
- `low`: 0 a 29.

### 8.3. Alcance del score

El score:

- sirve para ordenar trabajo humano;
- explica las señales que sumaron puntos;
- no usa apellidos ni infiere etnia, religión, género u otras características protegidas;
- no garantiza compra, conversión ni situación económica;
- depende de la calidad y actualidad de las fuentes.

---

## 9. Almacenamiento, trazabilidad y retención

La base de datos principal es Neon PostgreSQL. Prisma se utiliza para definir y validar el esquema y las migraciones.

Se almacenan:

- leads y datos enriquecidos;
- tareas de búsqueda;
- snapshots históricos por tarea;
- usuarios y roles;
- intentos de acceso;
- consumo de APIs;
- historial de exportaciones;
- eventos de seguridad;
- bloqueos y límites operativos;
- supresiones de email o teléfono;
- reservas de outreach y estado de contacto.

Política técnica actual:

- intentos de login: 90 días;
- historial de exportaciones: 365 días;
- eventos de seguridad: 365 días;
- supresiones de contacto: sin vencimiento automático;
- contenido de Google Places: no se conserva;
- evidencia DNC, batches y disposiciones de llamada: requieren una decisión formal de negocio y asesoría legal antes de campañas productivas.

---

## 10. Seguridad y controles

La implementación actual incluye:

- autenticación privada con Auth.js/NextAuth;
- sesiones JWT con revalidación de rol y aprobación;
- contraseñas con bcrypt;
- autorización administrativa en operaciones sensibles;
- rate limiting respaldado por PostgreSQL;
- registro de intentos de login y eventos administrativos;
- límites diarios y mensuales por proveedor;
- reserva atómica del presupuesto de Hunter;
- protección contra acceso del servidor a IP privadas o URLs internas;
- resolución DNS fijada durante la consulta para reducir riesgo SSRF;
- límites de tamaño, tiempo y redirecciones al revisar sitios externos;
- cabeceras HSTS, anti-frame, anti-MIME sniffing, política de permisos y CSP básica;
- respuestas sensibles y exportaciones con `no-store`;
- protección contra inyección de fórmulas en CSV;
- CI con auditoría de dependencias, validación de Prisma, tipos, lint, pruebas y build.

---

## 11. Tecnología y arquitectura

| Capa | Tecnología |
|---|---|
| Aplicación web | Next.js 15, App Router |
| Interfaz | React 19, Tailwind CSS |
| Autenticación | Auth.js / NextAuth |
| Base de datos | Neon PostgreSQL |
| Esquema y migraciones | Prisma |
| Tareas en segundo plano | Inngest |
| Validación | Zod |
| Auditoría HTML | Axios y Cheerio |
| Telefonía y zona horaria | libphonenumber-js y tz-lookup |
| Pruebas | Vitest |
| Despliegue previsto | Vercel + Neon + Inngest |

### Validación técnica realizada

Al 30 de julio de 2026:

- 26 archivos de prueba aprobados;
- 112 pruebas aprobadas;
- TypeScript sin errores;
- lint sin advertencias;
- build de producción completado;
- esquema Prisma válido;
- auditoría de dependencias de producción: 0 vulnerabilidades conocidas reportadas por `npm audit`.

Estas validaciones demuestran consistencia del código, pero no sustituyen pruebas de carga, recuperación, proveedores reales y operación de campañas en staging.

---

## 12. Limitaciones actuales

### 12.1. Dependencia de proveedores

La cobertura depende de la disponibilidad y calidad de OpenStreetMap, Overpass, Geoapify, Google, Hunter y otros servicios. Ninguna fuente garantiza que todos los negocios tengan teléfono, sitio, email, dirección o categoría actualizada.

### 12.2. Capacidad de Overpass

Los endpoints públicos de Overpass no ofrecen el nivel de servicio necesario para escalar. La documentación operativa registra una prueba de 100 tareas con concurrencia 6 y una tasa de error de 55%. Debe utilizarse una instancia propia o un proveedor con SLA antes de aumentar volumen.

### 12.3. Cobertura parcial de Geoapify

La integración de Places solo tiene categorías específicas para una parte de las industrias. Para categorías no mapeadas, la plataforma depende de OpenStreetMap.

### 12.4. Auditoría limitada

Por defecto se auditan como máximo 20 sitios por tarea, con tope configurable de 50. La auditoría:

- puede ser bloqueada por `robots.txt`;
- puede no interpretar contenido cargado únicamente con JavaScript;
- no supera captchas ni autenticación;
- limita páginas, redirecciones, tamaño y tiempo;
- puede quedar incompleta por cuota o fallo de PageSpeed/CrUX.

El analizador de `robots.txt` es conservador pero básico: interpreta principalmente `User-agent: *` y reglas `Disallow`; no implementa todavía toda la especificación.

### 12.5. Scoring condicionado por datos incompletos

Algunos campos del pain score, como rating y reseñas, existen en el modelo pero normalmente no llegan desde las fuentes persistentes actuales. El adaptador de Census ZBP tampoco está conectado al flujo. Por ello, el score debe leerse como una priorización relativa basada en las señales disponibles, no como un análisis exhaustivo del mercado.

### 12.6. Estado comercial

En el flujo persistente un negocio descubierto se registra como activo, salvo filtros y señales disponibles. OpenStreetMap no garantiza que cada establecimiento continúe operando. La actividad comercial debe verificarse antes de contactar.

### 12.7. Email

- Un MX válido no demuestra que el buzón exista.
- Hunter requiere créditos y configuración.
- Aún debe configurarse completamente el dominio remitente, SPF, DKIM, DMARC, return path, tracking, rebotes, complaints y unsubscribe.
- Las bajas y hard bounces del proveedor de envío deben conectarse a `contact_suppressions`.

### 12.8. Llamadas y DNC

LeadForge no consulta por sí sola un registro nacional DNC. El flujo actual exporta teléfonos y permite importar el resultado de un proveedor externo.

El brief de llamada y la acción interactiva verifican teléfono E.164, zona horaria, DNC `clear` y horario local. El CSV entrega la zona horaria al dialer, pero la ventana de llamada debe aplicarse también en la herramienta de marcación.

### 12.9. Smartlead

El sincronizador directo actual selecciona registros con email y evita duplicados, pero todavía debe alinearse con las reglas estrictas de la exportación de campaña:

- exigir verificación de buzón;
- revisar supresiones;
- respetar reserva y estado de outreach;
- utilizar correctamente el email principal o del responsable;
- registrar bajas, rebotes, complaints y respuestas mediante webhooks.

Hasta completar este ajuste, la exportación CSV verificada es el canal más controlado.

### 12.10. Google Places

La búsqueda devuelve un máximo limitado por consulta y puede ejecutar hasta tres variantes. Los datos se muestran en vivo, no se guardan ni exportan. Esto protege el cumplimiento, pero impide construir historial con contenido de Google.

Las políticas de Google también exigen atribución visual adecuada al mostrar contenido de Places. Debe validarse la presentación final contra la versión vigente de sus políticas antes del lanzamiento.

### 12.11. Privacidad y documentos legales

Las páginas actuales de privacidad y términos explican el uso de Google Places y la responsabilidad general, pero deben ampliarse para describir:

- Hunter;
- NVIDIA/Nemotron;
- Smartlead u otra plataforma de envío;
- proveedor DNC;
- periodos de retención;
- derechos y procesos de eliminación/corrección;
- transferencias a proveedores y jurisdicciones aplicables.

### 12.12. Monitoreo

Existe un endpoint de salud y un panel administrativo básico, pero faltan alertas centralizadas para:

- errores de Inngest;
- respuestas 429 y 5xx;
- presupuesto agotado;
- cola estancada;
- tareas huérfanas;
- rebotes y complaints;
- degradación de proveedores.

El endpoint de salud calcula detalles internos, pero actualmente solo devuelve el estado general y la fecha; debe exponer información útil de forma segura o enviarla a una plataforma de monitoreo.

### 12.13. Rate limiting

El rate limiter abre el acceso si la base de datos falla para no bloquear usuarios legítimos. Es una decisión de disponibilidad, pero en operaciones sensibles conviene combinarlo con un límite externo en CDN/WAF. Los presupuestos de PageSpeed, Geoapify, Google Places y Nemotron son controles de consulta y podrían superar el límite por una pequeña cantidad bajo concurrencia; Hunter sí utiliza reserva atómica.

### 12.14. Pruebas

La cobertura automatizada actual se concentra en lógica, normalización, scoring y rutas API. Faltan:

- pruebas end-to-end con navegador;
- pruebas contractuales contra proveedores en staging;
- pruebas periódicas de restauración;
- prueba de carga aprobada con la infraestructura definitiva.

### 12.15. Alcance organizacional

La base actual es single-tenant y de acceso servidor. Si se convierte en un producto para múltiples clientes, será necesario agregar organizaciones, permisos por cuenta, aislamiento de datos y posiblemente RLS por tenant.

---

## 13. Mejoras recomendadas

### Prioridad P0: antes de campañas productivas

1. **Completar producción:** configurar Vercel, Neon, `AUTH_SECRET`, Inngest y todas las claves necesarias; aplicar migraciones y probar backup/restauración.
2. **Estabilizar descubrimiento:** sustituir Overpass público por una instancia propia o servicio con SLA; repetir pruebas de 100 tareas y ajustar concurrencia.
3. **Cerrar cumplimiento de email:** configurar autenticación del dominio, unsubscribe, rebotes, complaints y supresiones automáticas.
4. **Cerrar cumplimiento de llamadas:** contratar un proveedor DNC autorizado, automatizar importación y garantizar que el dialer respete zona horaria y ventana local.
5. **Endurecer Smartlead:** aplicar exactamente las mismas reglas de verificación, supresión, reserva y trazabilidad utilizadas en la exportación segura.
6. **Implementar observabilidad:** alertas de cola, tareas, proveedores, presupuestos y campañas.
7. **Actualizar privacidad y términos:** incluir todos los proveedores y procesos reales.

### Prioridad P1: calidad y operación

1. ampliar mapeos de industria en Geoapify o incorporar una fuente licenciada con mejor cobertura;
2. crear una cola de revisión para teléfonos sin zona horaria y leads sin canal utilizable;
3. verificar periódicamente actividad, datos de contacto y antigüedad de la auditoría;
4. conectar Census ZBP al ranking de mercado o eliminar referencias a competencia que no estén respaldadas por datos en vivo;
5. mejorar el parser de `robots.txt`;
6. agregar panel de batches, contactos, respuestas, rebotes, bajas y conversiones;
7. medir resultados por mercado, industria, canal, batch y servicio recomendado;
8. añadir webhooks del proveedor de email y del dialer;
9. definir formalmente la retención de evidencia DNC y disposiciones.

### Prioridad P2: evolución de producto

1. multi-tenancy y permisos por organización;
2. pruebas end-to-end y pruebas contractuales en staging;
3. caché segura y mejor administración de cuotas;
4. enriquecimiento adicional con proveedores licenciados;
5. reportes de ROI y embudo comercial;
6. integración CRM bidireccional;
7. explicaciones de frescura y confianza por campo;
8. procesos formales de corrección, eliminación y portabilidad.

---

## 14. Recomendación de uso

### Uso adecuado en el estado actual

- investigación de mercados;
- descubrimiento de empresas locales;
- priorización interna;
- revisión manual de oportunidades;
- pilotos limitados;
- exportaciones controladas después de validación;
- enriquecimiento sujeto a presupuesto.

### Uso que debe esperar

- campañas masivas autónomas;
- llamadas sin depuración DNC;
- email sin unsubscribe y supresiones conectadas;
- sincronización directa a Smartlead sin los filtros pendientes;
- operación de alto volumen sobre endpoints públicos de Overpass;
- servicio multicliente con aislamiento contractual.

---

## 15. Conclusión

LeadForge ya reúne los componentes centrales de una plataforma moderna de inteligencia comercial: descubrimiento, auditoría, scoring explicable, enriquecimiento, trazabilidad, exportación y coordinación por canal.

Su mayor fortaleza es que organiza la prospección alrededor de señales observables y conserva el origen de la información. Sus principales limitaciones no están en la interfaz o en el modelo básico, sino en la preparación operativa de producción, la dependencia de proveedores externos y el cumplimiento completo del último tramo de campaña.

Con las mejoras P0 completadas, la plataforma puede pasar de MVP avanzado a una operación controlada y medible. La expansión posterior debe concentrarse en calidad de datos, automatización de cumplimiento, resultados comerciales y aislamiento multicliente.

---

**Nota:** este documento describe el comportamiento técnico observado en el código revisado. Los términos de proveedores, licencias y obligaciones de marketing, privacidad y llamadas pueden cambiar y deben ser revisados por asesoría legal competente en cada jurisdicción.
