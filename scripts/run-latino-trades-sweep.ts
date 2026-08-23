/**
 * Barrido de oficios (framing · painting · landscaping) sobre las plazas
 * latinas de EE. UU., cargando a UNA subcuenta hasta llegar a un objetivo de
 * leads.
 *
 *   npm run sweep:latino-trades                      # fds-uk, meta 3.000
 *   npm run sweep:latino-trades -- --target=5000
 *   npm run sweep:latino-trades -- --workspace=cluster --concurrency=4
 *
 * Por qué un script propio y no `leads:volume-batch`: aquel corre el perfil de
 * captura de cada subcuenta (FDS.UK = Reino Unido, 16 rubros densos). Acá el
 * pedido es al revés — tres oficios concretos sobre el mercado latino de
 * EE. UU. — y no debe tocar la configuración del cron diario.
 *
 * Las tareas se insertan de a una, justo antes de ejecutarlas: el barrido
 * frena en cuanto alcanza la meta y no deja cientos de tareas encoladas que
 * nadie va a correr.
 *
 * OJO con el rendimiento esperado: en EE. UU. OpenStreetMap casi no tiene
 * oficios. Medido en vivo el 2026-08-23 sobre estas tres plazas:
 * painting @ Los Ángeles 2 leads (0 teléfonos), landscaping @ Houston 21
 * (y la muestra son viveros, no jardineros), framing @ Los Ángeles y
 * painting @ Miami HTTP 500 — la consulta amplia (craft=* + office=company
 * + shop=trade sobre una ciudad entera) es demasiado pesada para las
 * instancias públicas. Señal latina en todo eso: CERO.
 *
 * O sea: sin Google Places este barrido NO llega a 3.000 ni entrega leads
 * latinos, por más ciudades que recorra. Para que rinda hacen falta dos
 * variables de entorno además de DATABASE_URL:
 *
 *   GOOGLE_PLACES_API_KEY=...        # sin ella el refuerzo es un no-op
 *   BUDGET_GOOGLE_PLACES_DAILY=500   # el tope por código son 30/día
 *
 * El refuerzo gasta UNA consulta en español por tarea (buildLatinoQueries) y
 * sólo cuando la tarea viene con menos de 15 leads, que en estos oficios es
 * siempre: 155 plazas × 3 oficios = 465 consultas, dentro de las 900 del
 * cupo mensual.
 */

// Sin esto el archivo no es módulo y sus funciones viven en el ámbito global,
// donde chocan con las homónimas de scripts/run-volume-batch.ts.
export {};

// Las auditorías son la parte lenta (~15-60s por sitio). Se captura ahora y se
// audita después, igual que el barrido de volumen. Se fija antes de los
// imports dinámicos porque los módulos leen el entorno al cargarse.
process.env.LEAD_AUDIT_LIMIT = "0";

const TRADES = ["framing", "painting", "landscaping"] as const;

interface ComboResult {
  city: string;
  state: string;
  industry: string;
  taskId: string;
  status: "completed" | "error";
  leads: number;
  error?: string;
}

function numberArg(name: string, fallback: number, min: number, max: number): number {
  const prefix = `--${name}=`;
  const raw = process.argv.find((value) => value.startsWith(prefix))?.slice(prefix.length);
  const value = Number(raw ?? fallback);
  return Number.isFinite(value) ? Math.max(min, Math.min(max, Math.trunc(value))) : fallback;
}

function stringArg(name: string, fallback: string): string {
  const prefix = `--${name}=`;
  return process.argv.find((value) => value.startsWith(prefix))?.slice(prefix.length) ?? fallback;
}

async function main() {
  const [{ getSql }, { executeScrapeTask }, { VOLUME_MARKETS, volumeDayNumber }, { listWorkspaces }, { SPANISH_LANGUAGE_SIGNAL_SQL }] =
    await Promise.all([
      import("../src/lib/db"),
      import("../src/lib/tasks/runner"),
      import("../src/lib/markets/volumeBatch"),
      import("../src/lib/workspaces"),
      import("../src/lib/leads/language"),
    ]);
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");

  const target = numberArg("target", 3000, 1, 100_000);
  const concurrency = numberArg("concurrency", 6, 1, 8);
  const offset = numberArg("offset", volumeDayNumber(), 0, 1_000_000);
  const slug = stringArg("workspace", "fds-uk");

  const workspace = (await listWorkspaces()).find((w) => w.slug === slug);
  if (!workspace) throw new Error(`La subcuenta "${slug}" no existe.`);
  const workspaceId = workspace.id;

  const sql = getSql();
  const industryList = `(${TRADES.map((_, i) => `$${i + 2}`).join(", ")})`;
  const [before] = (await sql(
    `SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE ${SPANISH_LANGUAGE_SIGNAL_SQL})::int AS es
     FROM leads l
     WHERE l.workspace_id = $1 AND l.keyword IN ${industryList}`,
    [workspaceId, ...TRADES],
  )) as Array<Record<string, unknown>>;

  // Ciudad primero: los tres oficios de una plaza salen juntos, así una
  // corrida corta cubre plazas enteras en vez de un oficio a medias.
  const combos = VOLUME_MARKETS.flatMap((_, index) => {
    const market = VOLUME_MARKETS[(offset + index) % VOLUME_MARKETS.length];
    return TRADES.map((industry) => ({ ...market, industry }));
  });

  console.log(JSON.stringify({
    sweep: "latino-trades",
    workspace: workspace.slug,
    trades: TRADES,
    target,
    combos: combos.length,
    concurrency,
    inventarioPrevio: { total: Number(before?.total ?? 0), conSeñalEspañol: Number(before?.es ?? 0) },
    placesActivo: Boolean(process.env.GOOGLE_PLACES_API_KEY?.trim()),
  }, null, 2));

  const startedAt = Date.now();
  const results: ComboResult[] = [];
  let cursor = 0;
  let leadsTotal = 0;

  async function worker() {
    while (cursor < combos.length && leadsTotal < target) {
      const combo = combos[cursor++];
      const rows = (await sql`
        INSERT INTO scrape_tasks (keyword, location, provider, status, sources, request_payload, workspace_id)
        VALUES (
          ${combo.industry},
          ${`${combo.city}, ${combo.state}`},
          'overpass', 'queued',
          ARRAY['openstreetmap', 'chamber_directory', 'structured_data'],
          ${JSON.stringify({
            provider: "overpass",
            industry: combo.industry,
            city: combo.city,
            state: combo.state,
            country: "US",
            workspaceId,
          })}::jsonb,
          ${workspaceId}
        )
        RETURNING id::text AS id
      `) as Array<Record<string, unknown>>;
      const taskId = String(rows[0].id);
      const base = { city: combo.city, state: combo.state, industry: combo.industry, taskId };
      try {
        const result = await executeScrapeTask(taskId);
        leadsTotal += result.leadsCount;
        results.push({ ...base, status: "completed", leads: result.leadsCount });
      } catch (error) {
        results.push({
          ...base,
          status: "error",
          leads: 0,
          error: error instanceof Error ? error.message.slice(0, 200) : String(error),
        });
      }
      if (results.length % 5 === 0 || leadsTotal >= target) {
        console.log(JSON.stringify({
          progreso: `${results.length}/${combos.length} tareas`,
          leads: leadsTotal,
          meta: target,
          errores: results.filter((r) => r.status === "error").length,
          minutos: Math.round((Date.now() - startedAt) / 6000) / 10,
        }));
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const taskIds = results.map((r) => r.taskId);
  const [after] = (await sql(
    `SELECT COUNT(DISTINCT l.id)::int AS total,
            COUNT(DISTINCT l.id) FILTER (WHERE ${SPANISH_LANGUAGE_SIGNAL_SQL})::int AS es,
            COUNT(DISTINCT l.id) FILTER (WHERE l.phone_e164 IS NOT NULL)::int AS con_telefono
     FROM leads l
     JOIN task_leads tl ON tl.lead_id = l.id
     WHERE tl.task_id = ANY($1::uuid[])`,
    [taskIds],
  )) as Array<Record<string, unknown>>;

  const porOficio = TRADES.map((trade) => ({
    oficio: trade,
    tareas: results.filter((r) => r.industry === trade).length,
    leads: results.filter((r) => r.industry === trade).reduce((sum, r) => sum + r.leads, 0),
  }));
  const errores = results.filter((r) => r.status === "error");

  console.log(JSON.stringify({
    completo: true,
    metaAlcanzada: leadsTotal >= target,
    tareas: results.length,
    leads: leadsTotal,
    // El total del barrido cuenta cada lead una vez aunque dos tareas lo hayan
    // tocado; `leads` suma por tarea.
    leadsUnicos: Number(after?.total ?? 0),
    conSeñalEspañol: Number(after?.es ?? 0),
    conTeléfono: Number(after?.con_telefono ?? 0),
    porOficio,
    minutos: Math.round((Date.now() - startedAt) / 6000) / 10,
    tasaError: results.length ? Math.round((errores.length / results.length) * 100) / 100 : 0,
    mejores: [...results].sort((a, b) => b.leads - a.leads).slice(0, 10)
      .map((r) => ({ combo: `${r.industry} @ ${r.city}`, leads: r.leads })),
    errores: errores.slice(0, 10).map((r) => ({ combo: `${r.industry} @ ${r.city}`, error: r.error })),
  }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
