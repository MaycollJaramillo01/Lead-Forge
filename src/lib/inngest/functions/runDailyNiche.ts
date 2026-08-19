import { getSql } from "@/lib/db";
import { autoSelectMarkets, dailyNicheKey, getDailyNicheIndustries, type DailyNicheCountry } from "@/lib/markets/dailyNiche";
import { WORKSPACE_CAPTURE_PROFILES } from "@/lib/markets/volumeBatch";
import { enqueueScrapeTask } from "@/lib/tasks/service";
import { listWorkspaces } from "@/lib/workspaces";
import { inngest } from "../client";
import { enqueueVolumeBatch } from "./runVolumeBatch";
import { pushHotLeadsToDialer } from "@/lib/outreach/push-to-dialer";

const MARKETS_PER_COUNTRY = Math.max(1, Number(process.env.DAILY_NICHE_MARKETS ?? "5"));
const INDUSTRIES_PER_DAY = Math.max(1, Number(process.env.DAILY_NICHE_INDUSTRIES ?? "4"));

/** Fan out several industries across several auto-selected markets, not just one of each. */
async function enqueueCountryNiche(
  country: DailyNicheCountry,
  at: Date,
  workspaceId: string,
  industryPool?: ReadonlyArray<string>,
) {
  const key = dailyNicheKey(at);
  // Una subcuenta con rubros propios (hospitalidad en España) no debe recibir
  // el nicho genérico del día: rota sobre su propia lista.
  const industries = industryPool?.length
    ? Array.from({ length: Math.min(INDUSTRIES_PER_DAY, industryPool.length) }, (_, index) => ({
        slug: industryPool[(Math.floor(at.getTime() / 86_400_000) + index) % industryPool.length],
      }))
    : getDailyNicheIndustries(at, INDUSTRIES_PER_DAY);
  const markets = autoSelectMarkets(country, at, MARKETS_PER_COUNTRY);
  // La idempotencia mira SOLO las tareas de esta misma subcuenta. Sin el
  // filtro, un usuario de otro workspace puede crear una tarea con la clave
  // del día (dailyNicheKey se acepta desde /api/campaigns) y bloquear esa
  // combinación para el cron.
  const sql = getSql();
  const results: Array<{ country: string; industry: string; city: string; taskId: string; duplicate: boolean }> = [];

  for (const industry of industries) {
    for (const market of markets) {
      // `status <> 'error'` es lo que evita perder el nicho del día: si el
      // encolado falló, enqueueScrapeTask dejó la fila en 'error' y relanzó.
      // Al reintentar el step, esta query la encontraba, la daba por duplicada
      // y esa combinación no se volvía a encolar nunca.
      const existing = (await sql`
        SELECT id FROM scrape_tasks
        WHERE request_payload->>'dailyNicheKey' = ${key}
          AND request_payload->>'country' = ${country}
          AND request_payload->>'city' = ${market.city}
          AND request_payload->>'industry' = ${industry.slug}
          AND workspace_id = ${workspaceId}
          AND COALESCE(status, '') <> 'error'
        LIMIT 1
      `) as Array<Record<string, unknown>>;
      if (existing[0]) {
        results.push({ country, industry: industry.slug, city: market.city, taskId: String(existing[0].id), duplicate: true });
        continue;
      }
      const taskId = await enqueueScrapeTask({
        provider: "overpass",
        industry: industry.slug,
        country,
        city: market.city,
        state: market.state || undefined,
        requirePhone: true,
        dailyNicheKey: key,
        workspaceId,
      });
      results.push({ country, industry: industry.slug, city: market.city, taskId, duplicate: false });
    }
  }
  return { country, industries: industries.map((i) => i.slug), markets: results };
}

/**
 * El nicho diario corre para cada subcuenta con perfil de captura, en el país
 * de ese cliente. Antes resolvía una sola subcuenta por defecto, así que
 * FDS.UK y MAO AGENCY no recibían nada del cron.
 */
async function enqueueAllWorkspaces(at: Date) {
  const workspaces = await listWorkspaces();
  const runs = [];
  for (const workspace of workspaces) {
    const profile = WORKSPACE_CAPTURE_PROFILES[workspace.slug];
    if (!profile) continue;
    runs.push({
      workspace: workspace.slug,
      ...(await enqueueCountryNiche(profile.country, at, workspace.id, profile.industries)),
    });
  }
  return runs;
}

/** Lo que un agente puede llamar en una jornada, con algo de holgura. */
const DIALER_DAILY_LIMIT = 120;

export const runDailyNiche = inngest.createFunction(
  { id: "run-daily-niche", name: "Run daily niche searches", retries: 2 },
  { cron: "0 0 * * *" },
  async ({ step }) => {
    const at = new Date();
    const niches = await step.run("queue-daily-niche", () => enqueueAllWorkspaces(at));
    // La captura en volumen (meta de 2.000 leads/día por subcuenta) va como
    // paso de este cron y no como función propia: el plan de Inngest admite 5
    // funciones y la validación es todo-o-nada. Ver runVolumeBatch.ts.
    const volume = await step.run("queue-volume-batch", () => enqueueVolumeBatch(at));

    // El envío al marcador va aquí por el mismo motivo que la captura en
    // volumen: el plan admite 5 funciones. A medianoche deja la cola lista
    // para cuando el agente empieza su turno.
    //
    // Solo se marca FDS.UK: reserveHotLeadsForDialer acota por
    // DIALER_WORKSPACE_SLUG y falla cerrado. Importa ahora que las tres
    // subcuentas capturan — Cluster y MAO son clientes, y llamar a sus leads
    // sería competirles.
    //
    // Nunca tumba el cron: capturar leads es lo que no puede perderse, y un
    // envío fallido se reintenta mañana con los mismos leads porque la reserva
    // se libera sola.
    const dialer = await step.run("push-hot-leads-to-dialer", async () => {
      try {
        return await pushHotLeadsToDialer(DIALER_DAILY_LIMIT);
      } catch (error) {
        return { skipped: error instanceof Error ? error.message : String(error) };
      }
    });

    return { key: dailyNicheKey(at), searches: niches, volume, dialer };
  },
);
