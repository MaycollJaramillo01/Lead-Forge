import { getSql } from "@/lib/db";
import { runAudit, type AuditResult } from "@/lib/audit";
import { isSmallBusinessLead } from "@/lib/markets/chains";
import { findLatinoAudienceSignal } from "@/lib/markets/latinoConstruction";
import {
  buildDedupeKey,
  normalizeName,
  normalizePhone,
  normalizeWebsite,
  normalizeZip,
} from "@/lib/normalize";
import { businessFeedProvider } from "@/lib/providers/businessFeed";
import { chamberDirectoryProvider } from "@/lib/providers/chamberDirectory";
import { geoapifyProvider, geocodeCity, geocodeZip } from "@/lib/providers/geoapify";
import { discoverPlaces, googlePlacesEnabled } from "@/lib/providers/googlePlaces";
import { licenseRegistryProvider } from "@/lib/providers/licenseRegistry";
import { overpassProvider } from "@/lib/providers/overpass";
import { structuredDataProvider } from "@/lib/providers/structuredData";
import type { DiscoveryParams, NormalizedLead } from "@/lib/providers/types";
import { computeOpportunityScore, type OpportunityScoreResult } from "@/lib/scoring";
import { resolveLeadTimeZone } from "@/lib/outreach/channel";
import { withinDailyBudget } from "@/lib/usage/log";
import type { ScrapeTaskPayload } from "./service";

export interface PreparedLead {
  raw: NormalizedLead;
  normalizedName: string;
  normalizedPhone: string;
  normalizedWebsite: string;
  normalizedZip: string;
  dedupeKey: string;
  audit: AuditResult | null;
  score: OpportunityScoreResult;
  latinoSignal: string | null;
  phoneSource: string | null;
}

export interface TaskResult {
  taskId: string;
  leadsCount: number;
  status: "completed";
}

function auditSignals(audit: AuditResult | null) {
  const tech = (audit?.techStack ?? {}) as Record<string, unknown>;
  return {
    websiteReachable: audit?.httpStatus != null ? audit.httpStatus < 400 : null,
    cheapBuilder: (tech.cheapBuilder as boolean | undefined) ?? null,
    hasContactForm: (tech.hasContactForm as boolean | undefined) ?? null,
  };
}

/** Pure normalization + transparent propensity scoring, exported for tests. */
export function prepareLead(
  raw: NormalizedLead,
  audit: AuditResult | null = null,
  latinoSignal: string | null = null,
  phoneSource: string | null = null,
): PreparedLead {
  const normalizedName = normalizeName(raw.business_name);
  const normalizedPhone = normalizePhone(raw.phone, raw.country);
  const normalizedWebsite = normalizeWebsite(raw.website);
  const normalizedZip = normalizeZip(raw.zip, raw.country);
  const signals = auditSignals(audit);
  const score = computeOpportunityScore({
    industry: raw.industry,
    isActive: true,
    hasPhone: Boolean(normalizedPhone),
    hasEmail: Boolean(raw.email?.trim()),
    hasAddress: Boolean(raw.address?.trim() || raw.city?.trim()),
    hasWebsite: Boolean(normalizedWebsite),
    websiteReachable: signals.websiteReachable,
    perfScore: audit?.perfScore ?? null,
    isMobileFriendly: audit?.isMobileFriendly ?? null,
    hasHttps: audit?.hasHttps ?? null,
    cheapBuilder: signals.cheapBuilder,
    hasContactForm: signals.hasContactForm,
    inCrux: audit?.inCrux ?? null,
  });

  return {
    raw,
    normalizedName,
    normalizedPhone,
    normalizedWebsite,
    normalizedZip,
    dedupeKey: buildDedupeKey(raw.business_name, normalizedZip, normalizedPhone, raw.country, raw.city),
    audit,
    score,
    latinoSignal,
    phoneSource: normalizedPhone ? (phoneSource ?? raw.source) : null,
  };
}

/** Enforces the permanent-search contract after source and website enrichment. */
export function filterLeadsForPersistence(
  leads: PreparedLead[],
  requirePhone: boolean,
): PreparedLead[] {
  if (!requirePhone) return leads;
  return leads.filter((lead) => Boolean(lead.normalizedName && lead.normalizedPhone));
}

/** How long a business stays "already captured" and is skipped on re-scrape. */
const DEDUP_WINDOW_DAYS = Math.max(0, Number(process.env.SCRAPE_DEDUP_DAYS ?? "30"));

/**
 * Drops leads whose dedupe_key was already captured within the dedup window so
 * a monthly (or more frequent) re-scrape never re-imports the same businesses.
 * Set SCRAPE_DEDUP_DAYS=0 to disable.
 *
 * Excepción deliberada: una recaptura que trae un dato de contacto que el
 * registro guardado NO tiene (teléfono, web o email) se conserva en vez de
 * descartarse — persistLead hace upsert con COALESCE, así que ese dato se
 * fusiona sobre el registro existente en lugar de crear un duplicado. Antes,
 * la ventana tiraba la versión con más información por llegar segunda.
 *
 * La ventana es POR SUBCUENTA. Sin el filtro de workspace, un negocio captado
 * por una subcuenta desaparecía de las búsquedas de todas las demás durante la
 * ventana entera, y esa subcuenta jamás llegaba a tenerlo: cada workspace es un
 * inventario de leads independiente.
 */
export async function excludeRecentlySeen(
  leads: PreparedLead[],
  workspaceId: string,
): Promise<PreparedLead[]> {
  if (DEDUP_WINDOW_DAYS <= 0) return leads;
  const keys = [...new Set(leads.map((lead) => lead.dedupeKey).filter(Boolean))];
  if (!keys.length) return leads;
  const sql = getSql();
  const rows = (await sql`
    SELECT dedupe_key,
      (phone_e164 IS NULL) AS stored_sin_telefono,
      (NULLIF(website, '') IS NULL) AS stored_sin_web,
      (NULLIF(email, '') IS NULL) AS stored_sin_email
    FROM leads
    WHERE dedupe_key = ANY(${keys}::text[])
      AND workspace_id = ${workspaceId}
      AND last_seen_at >= NOW() - make_interval(days => ${DEDUP_WINDOW_DAYS})
  `) as Array<Record<string, unknown>>;
  const seen = new Map(rows.map((row) => [String(row.dedupe_key), row]));
  return leads.filter((lead) => {
    const stored = seen.get(lead.dedupeKey);
    if (!stored) return true;
    return (
      (Boolean(stored.stored_sin_telefono) && Boolean(lead.normalizedPhone)) ||
      (Boolean(stored.stored_sin_web) && Boolean(lead.normalizedWebsite)) ||
      (Boolean(stored.stored_sin_email) && Boolean(lead.raw.email?.trim()))
    );
  });
}

/** Pure in-batch dedupe and sales-priority ordering. */
export function dedupeAndRankLeads(leads: PreparedLead[]): PreparedLead[] {
  const bestByKey = new Map<string, PreparedLead>();
  for (const lead of leads) {
    if (!lead.normalizedName) continue;
    const current = bestByKey.get(lead.dedupeKey);
    if (!current || lead.score.opportunityScore > current.score.opportunityScore) {
      bestByKey.set(lead.dedupeKey, lead);
    }
  }
  return [...bestByKey.values()].sort((a, b) =>
    b.score.opportunityScore - a.score.opportunityScore ||
    b.score.contactabilityScore - a.score.contactabilityScore ||
    a.raw.business_name.localeCompare(b.raw.business_name),
  );
}

/**
 * Rubros donde OpenStreetMap no tiene el dato en EE. UU.: los oficios se
 * etiquetan con craft=* y esa práctica es europea, no norteamericana. Medido
 * contra producción (90 días): painting 0,3 leads/tarea, roofing 1,1,
 * plumbing 1,5 — contra restaurants 281 y beauty 68.
 */
const OSM_BLIND_INDUSTRIES = new Set([
  "roofing", "hvac", "plumbing", "painting", "flooring", "remodeling", "framing",
  "landscaping", "contractors", "cleaning", "junk_car_removal",
  "moving_hauling", "tax_prep", "money_services",
]);

/** Debajo de esto la tarea se considera vacía y vale gastar una consulta. */
const PLACES_TOPUP_THRESHOLD = Math.max(
  0,
  Number(process.env.GOOGLE_PLACES_TOPUP_THRESHOLD ?? "15"),
);

/** 30/día × 30 días = las 900 de BUDGET_GOOGLE_PLACES_MONTHLY, repartidas. */
const PLACES_DAILY_CAP = 30;

/**
 * Cero leads CON alguna fuente caída no es un mercado vacío: es una fuente que
 * no respondió. Antes la tarea solo estallaba si fallaban TODAS, pero los
 * scrapers sin fuentes configuradas "tienen éxito" devolviendo [], así que un
 * 429 de Overpass —la única fuente productiva en la mayoría de las plazas—
 * cerraba la tarea en 'completed' con 0 leads: idéntica a una plaza sin
 * negocios. Nadie la reintentaba y ensuciaba las métricas de mercado. Como
 * error entra en los reintentos de Inngest y en reconcileStuckTasks.
 */
export function shouldFailDiscovery(found: number, failed: number): boolean {
  return found === 0 && failed > 0;
}

async function discover(input: ScrapeTaskPayload): Promise<NormalizedLead[]> {
  const params: DiscoveryParams = {
    industry: input.industry,
    country: input.country ?? "US",
    city: input.city,
    state: input.state,
    zip: input.zip,
    center: input.centerLat != null && input.centerLon != null
      ? { lat: input.centerLat, lon: input.centerLon }
      : undefined,
    radiusKm: input.radiusKm,
  };

  if (input.zip && !input.city && !params.center) {
    const bbox = await geocodeZip(input.zip, input.country ?? "US");
    if (!bbox) throw new Error(`No se pudo delimitar el ZIP ${input.zip}`);
    params.bbox = bbox;
  }

  // Overpass resolves a bare city by administrative-boundary name (precise,
  // avoids homonym cities) and must keep using `params` untouched. Geoapify
  // has no such lookup, so give it its own resolved bbox — otherwise every
  // city-based task (the entire automated pipeline: daily niche, sweeps,
  // stress tests) never reaches Geoapify at all, regardless of budget/key.
  let geoapifyParams = params;
  if (
    !params.bbox && !params.center && input.city && process.env.GEOAPIFY_API_KEY &&
    (await withinDailyBudget("geoapify", "BUDGET_GEOAPIFY_DAILY"))
  ) {
    const cityBbox = await geocodeCity(input.city, input.state, input.country ?? "US");
    if (cityBbox) geoapifyParams = { ...params, bbox: cityBbox };
  }

  const requests: Array<Promise<NormalizedLead[]>> = [overpassProvider.discover(params)];
  if (process.env.GEOAPIFY_API_KEY && (geoapifyParams.bbox || geoapifyParams.center)) {
    requests.push(geoapifyProvider.discover(geoapifyParams));
  }
  // No-API scrapers (structured data, chamber directories, license
  // registries, business feeds): each reads its own env-configured source
  // list and is a same-tick no-op ([] with zero fetches) until sources are
  // added, so they're always safe to include. See docs/no-api-scraping.md.
  requests.push(
    structuredDataProvider.discover(params),
    chamberDirectoryProvider.discover(params),
    licenseRegistryProvider.discover(params),
    businessFeedProvider.discover(params),
  );
  const settled = await Promise.allSettled(requests);
  const successful: NormalizedLead[] = settled
    .filter((result): result is PromiseFulfilledResult<NormalizedLead[]> => result.status === "fulfilled")
    .flatMap((result) => result.value);
  // Un fallo parcial cerraba la tarea en 'completed' con menos leads y sin
  // rastro de qué fuente se cayó: quedaba como si el mercado estuviera vacío.
  const failures = settled.filter(
    (result): result is PromiseRejectedResult => result.status === "rejected",
  );
  if (failures.length) {
    console.warn("[discover] fuentes caídas", {
      industry: input.industry,
      location: [input.city, input.state, input.zip].filter(Boolean).join(", "),
      failed: failures.length,
      total: settled.length,
      errors: failures.map((failure) =>
        failure.reason instanceof Error ? failure.reason.message : String(failure.reason),
      ),
    });
  }
  // Refuerzo con Google Places SOLO donde OSM es ciego. Medido: craft=roofer
  // tiene 5.944 objetos en todo el planeta, así que en EE. UU. los oficios no
  // están mapeados y la tarea cierra en ~0 por más que se afine la consulta.
  // No se dispara en los rubros densos (restaurants rinde 281 leads/tarea por
  // OSM): el cupo son 1.000 llamadas/mes y gastarlo ahí lo agota en un día
  // dejando a los oficios sin nada. Una sola consulta por tarea, con tope
  // diario propio para que las 900 del mes se repartan y no se quemen juntas.
  if (
    googlePlacesEnabled() &&
    OSM_BLIND_INDUSTRIES.has(input.industry) &&
    successful.length < PLACES_TOPUP_THRESHOLD &&
    (await withinDailyBudget("google_places", "BUDGET_GOOGLE_PLACES_DAILY", PLACES_DAILY_CAP))
  ) {
    try {
      successful.push(...(await discoverPlaces(params, 1)));
    } catch (error) {
      // El refuerzo es aditivo: que Places falle o se quede sin cupo no puede
      // tumbar una tarea que ya trajo lo suyo por las demás fuentes.
      console.warn("[discover] refuerzo Places no disponible", {
        industry: input.industry,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  // Ver shouldFailDiscovery: cero leads CON una fuente caída no es un mercado
  // vacío, es una fuente que no respondió.
  //
  // Va DESPUÉS del refuerzo a propósito. Estaba antes, y entonces una tarea de
  // oficio en la que Overpass devolvía 500 (medido: la consulta amplia sobre
  // una ciudad grande los devuelve la mitad de las veces) estallaba sin llegar
  // nunca a Places — el refuerzo se saltaba justo en el caso para el que
  // existe, el de quedarse sin ninguna otra fuente.
  if (shouldFailDiscovery(successful.length, failures.length)) {
    throw failures[0]!.reason ?? new Error("Las fuentes de descubrimiento no respondieron");
  }

  return successful;
}

async function auditDiscoveredLeads(
  leads: NormalizedLead[],
  requirePhone: boolean,
  workspaceId: string,
): Promise<PreparedLead[]> {
  // El nicho son PyMEs: las cadenas nacionales (Home Depot, Walmart, etc.)
  // se descartan antes de gastar auditorías o cupo de PageSpeed en ellas.
  const independents = leads.filter((raw) => isSmallBusinessLead(raw));
  // Toda tarea (no solo el sweep "latino_construction") revisa evidencia
  // pública de audiencia latina/español, para captar el máximo público
  // latino posible en cualquier industria, no solo construcción.
  const preliminary = independents.map((raw) => {
    const signal = findLatinoAudienceSignal(raw.business_name, raw.raw_tags);
    return prepareLead(raw, null, signal);
  });
  // Skip businesses already captured within the dedup window before spending
  // audits/quota on them; this is the "no repeats within a month" guarantee.
  const ranked = await excludeRecentlySeen(dedupeAndRankLeads(preliminary), workspaceId);
  const auditLimit = Math.max(0, Math.min(50, Number(process.env.LEAD_AUDIT_LIMIT ?? "20")));
  const websites = ranked
    .filter((lead) => lead.normalizedWebsite)
    .sort((a, b) => Number(Boolean(a.normalizedPhone)) - Number(Boolean(b.normalizedPhone)))
    .slice(0, auditLimit);
  const auditByKey = new Map<string, AuditResult>();

  // 2 concurrent audits: 4 simultaneous PageSpeed calls were tripping the per-minute quota (429)
  for (let index = 0; index < websites.length; index += 2) {
    const batch = websites.slice(index, index + 2);
    const audits = await Promise.all(batch.map((lead) => runAudit(lead.normalizedWebsite)));
    audits.forEach((audit, offset) => auditByKey.set(batch[offset].dedupeKey, audit));
  }

  const enriched = ranked.map((lead) => {
    const audit = auditByKey.get(lead.dedupeKey) ?? null;
    const websitePhone = !lead.normalizedPhone ? audit?.publicPhone : null;
    const raw = websitePhone ? { ...lead.raw, phone: websitePhone } : lead.raw;
    // Señal latina v2: si el nombre no la delató pero el sitio sí atiende en
    // español, vale igual — es justamente el "Mike's Auto Repair" de dueño
    // latino con web bilingüe que la detección por nombre pierde.
    return prepareLead(
      raw,
      audit,
      lead.latinoSignal ?? audit?.spanishSignal ?? null,
      websitePhone ? "official_website" : lead.phoneSource,
    );
  });
  return filterLeadsForPersistence(dedupeAndRankLeads(enriched), requirePhone);
}

// workspaceId es obligatorio: es parte de la clave de conflicto del upsert. Con
// él opcional, un lead sin subcuenta no deduplicaba contra nada (los NULL no
// colisionan en un índice único) y se insertaba repetido en cada corrida.
async function persistLead(taskId: string, lead: PreparedLead, workspaceId: string): Promise<string> {
  const sql = getSql();
  const category = lead.latinoSignal
    ? `${lead.raw.category} · ${lead.latinoSignal}`
    : lead.raw.category;
  const savedRows = await sql`
    INSERT INTO leads (
      task_id, source, name, normalized_name, dedupe_key,
      phone, website, email, street, city, region, postal_code, address,
      phone_e164, phone_timezone,
      category, source_url, keyword, location, country, is_active,
      latitude, longitude, opportunity_score, website_fit_score,
      ads_fit_score, contactability_score, opportunity_band,
      score_breakdown, score_version, audit_data, source_metadata,
      audited_at, last_seen_at, updated_at, workspace_id
    ) VALUES (
      ${taskId}, ${lead.raw.source}, ${lead.raw.business_name}, ${lead.normalizedName}, ${lead.dedupeKey},
      ${lead.normalizedPhone || null}, ${lead.normalizedWebsite || null}, ${lead.raw.email || null},
      ${lead.raw.address || null}, ${lead.raw.city || null}, ${lead.raw.state || null},
      ${lead.normalizedZip || null}, ${lead.raw.address || null},
      ${lead.normalizedPhone || null}, ${resolveLeadTimeZone(
        lead.raw.country,
        lead.raw.state,
        lead.raw.latitude ? Number(lead.raw.latitude) : null,
        lead.raw.longitude ? Number(lead.raw.longitude) : null,
        lead.raw.city,
      )},
      ${category || null},
      ${lead.raw.source === "openstreetmap" ? `https://www.openstreetmap.org/${lead.raw.source_id}` : null},
      ${lead.raw.industry}, ${[lead.raw.city, lead.raw.state].filter(Boolean).join(", ")},
      ${lead.raw.country}, true,
      ${lead.raw.latitude ? Number(lead.raw.latitude) : null},
      ${lead.raw.longitude ? Number(lead.raw.longitude) : null},
      ${lead.score.opportunityScore}, ${lead.score.websiteFitScore},
      ${lead.score.adsFitScore}, ${lead.score.contactabilityScore}, ${lead.score.priority},
      ${JSON.stringify(lead.score.scoreBreakdown)}::jsonb, 2,
      ${lead.audit ? JSON.stringify(lead.audit) : null}::jsonb,
      ${JSON.stringify({
        sourceId: lead.raw.source_id,
        rawTags: lead.raw.raw_tags,
        audienceLanguage: lead.latinoSignal ? "es" : null,
        languageSignal: lead.latinoSignal,
      })}::jsonb,
      ${lead.audit ? new Date() : null}, NOW(), NOW(),
      ${workspaceId}
    )
    -- La clave de conflicto incluye la subcuenta a propósito. Con UNIQUE sobre
    -- dedupe_key a secas, el segundo cliente que captaba el mismo negocio
    -- pisaba la fila del primero en vez de crear la suya, y nunca veía el lead.
    ON CONFLICT (workspace_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO UPDATE SET
      phone = COALESCE(NULLIF(EXCLUDED.phone, ''), leads.phone),
      phone_e164 = COALESCE(NULLIF(EXCLUDED.phone_e164, ''), leads.phone_e164),
      phone_timezone = COALESCE(EXCLUDED.phone_timezone, leads.phone_timezone),
      website = COALESCE(NULLIF(EXCLUDED.website, ''), leads.website),
      email = COALESCE(NULLIF(EXCLUDED.email, ''), leads.email),
      source_metadata = EXCLUDED.source_metadata,
      opportunity_score = EXCLUDED.opportunity_score,
      website_fit_score = EXCLUDED.website_fit_score,
      ads_fit_score = EXCLUDED.ads_fit_score,
      contactability_score = EXCLUDED.contactability_score,
      opportunity_band = EXCLUDED.opportunity_band,
      score_breakdown = EXCLUDED.score_breakdown,
      score_version = EXCLUDED.score_version,
      audit_data = COALESCE(EXCLUDED.audit_data, leads.audit_data),
      audited_at = COALESCE(EXCLUDED.audited_at, leads.audited_at),
      last_seen_at = NOW(),
      updated_at = NOW()
    RETURNING id
  `;
  const [saved] = savedRows as Array<Record<string, unknown>>;
  const leadId = String(saved.id);
  await sql`
    INSERT INTO task_leads (
      task_id, lead_id, business_name_snapshot, phone_snapshot,
      phone_source_snapshot, source_snapshot, captured_at
    ) VALUES (
      ${taskId}, ${leadId}, ${lead.raw.business_name}, ${lead.normalizedPhone || null},
      ${lead.phoneSource}, ${lead.raw.source}, ${new Date(lead.raw.captured_at)}
    )
    ON CONFLICT DO NOTHING
  `;
  return leadId;
}

/**
 * Runs already-discovered leads through the same chain-filter, dedupe,
 * audit, score and persist pipeline a live scrape task uses — for callers
 * that source NormalizedLeads outside the per-city discover() fan-out (e.g.
 * scripts/import-bulk-licenses.ts, which parses an entire state's license
 * file in one shot instead of querying per task).
 */
export async function ingestDiscoveredLeads(
  taskId: string,
  leads: NormalizedLead[],
  requirePhone = false,
): Promise<number> {
  const sql = getSql();
  const wsRows = await sql`SELECT workspace_id FROM scrape_tasks WHERE id = ${taskId} LIMIT 1`;
  const workspaceId = (wsRows[0] as Record<string, unknown> | undefined)?.workspace_id as string | null | undefined;
  // Fail-closed: sin subcuenta no se puede ni deduplicar ni guardar aislado, y
  // seguir adelante mezclaria inventario entre clientes.
  if (!workspaceId) throw new Error(`La tarea ${taskId} no tiene subcuenta asignada`);
  const ranked = await auditDiscoveredLeads(leads, requirePhone, workspaceId);
  for (const lead of ranked) await persistLead(taskId, lead, workspaceId);
  return ranked.length;
}

export async function executeScrapeTask(taskId: string): Promise<TaskResult> {
  const sql = getSql();
  const existingRows = await sql`
    SELECT id, status, leads_count, request_payload
    FROM scrape_tasks
    WHERE id = ${taskId}
    LIMIT 1
  `;
  const [existing] = existingRows as Array<Record<string, unknown>>;
  if (!existing) throw new Error(`Tarea ${taskId} no existe`);
  if (existing.status === "completed") {
    return { taskId, leadsCount: Number(existing.leads_count ?? 0), status: "completed" };
  }

  const lockKey = `scrape:${taskId}`;
  const lockRows = await sql`
    INSERT INTO task_locks (lock_key, locked_at, expires_at)
    VALUES (${lockKey}, NOW(), NOW() + INTERVAL '15 minutes')
    ON CONFLICT (lock_key) DO UPDATE
    SET locked_at = NOW(), expires_at = NOW() + INTERVAL '15 minutes'
    WHERE task_locks.expires_at < NOW()
    RETURNING lock_key
  `;
  const [lock] = lockRows as Array<Record<string, unknown>>;
  if (!lock) throw new Error(`Tarea ${taskId} ya está en ejecución`);

  try {
    const input = existing.request_payload as unknown as ScrapeTaskPayload;
    await sql`
      UPDATE scrape_tasks
      SET status = 'running', attempt_count = attempt_count + 1,
          review_reason = NULL, finished_at = NULL
      WHERE id = ${taskId}
    `;
    const discovered = await discover(input);
    await ingestDiscoveredLeads(taskId, discovered, Boolean(input.requirePhone));

    const countRows = await sql`
      SELECT COUNT(*)::int AS count FROM task_leads WHERE task_id = ${taskId}
    `;
    const [countRow] = countRows as Array<Record<string, unknown>>;
    const leadsCount = Number(countRow.count ?? 0);
    await sql`
      UPDATE scrape_tasks
      SET status = 'completed', leads_count = ${leadsCount}, finished_at = NOW()
      WHERE id = ${taskId}
    `;
    return { taskId, leadsCount, status: "completed" };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await sql`
      UPDATE scrape_tasks
      SET status = 'error', review_reason = ${message}, finished_at = NOW()
      WHERE id = ${taskId}
    `;
    throw error;
  } finally {
    await sql`DELETE FROM task_locks WHERE lock_key = ${lockKey}`;
  }
}
