import Link from "next/link";
import { redirect } from "next/navigation";
import { neon } from "@neondatabase/serverless";
import { ArrowLeft, ArrowRight, Download, Filter, Grid2X2, Languages, List, Search, X } from "lucide-react";
import { LeadListClient, type LeadListItem } from "./lead-list-client";
import { getWorkspaceId } from "@/lib/security/session";
import type { LeadPriority } from "@/lib/lead-enrichment";
import { LEAD_LANGUAGE_SELECT_SQL, SPANISH_LANGUAGE_SIGNAL_SQL, leadLanguageConditionSql, type LeadLanguageFilter } from "@/lib/leads/language";
import { WorkflowProgress } from "@/components/workflow-progress";
import { EmptyState } from "@/components/operational-state";

export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

function one(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function jsonStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function priorityOf(value: unknown): LeadPriority {
  return ["critical", "high", "medium", "low"].includes(String(value)) ? value as LeadPriority : "low";
}

function queryHref(sp: SearchParams, changes: Record<string, string | undefined>): string {
  const params = new URLSearchParams();
  Object.entries(sp).forEach(([key, value]) => {
    if (Array.isArray(value)) value.forEach((item) => params.append(key, item));
    else if (value) params.set(key, value);
  });
  Object.entries(changes).forEach(([key, value]) => value == null ? params.delete(key) : params.set(key, value));
  return `/leads${params.size ? `?${params}` : ""}`;
}

export default async function LeadsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const wsId = await getWorkspaceId();
  if (!wsId) redirect("/login");
  const db = neon(process.env.DATABASE_URL!);
  const sp = await searchParams;
  // Primer filtro y no negociable: la lista mostraba los leads de todas las
  // subcuentas, paginado y buscador incluidos.
  const conditions = ["LOWER(COALESCE(l.source, '')) <> 'yelp'", `l.workspace_id = $1`];
  const values: unknown[] = [wsId];
  let idx = 2;
  let taskJoin = "";
  let nameSelect = "l.name";
  let phoneSelect = "l.phone";
  let sourceSelect = "l.source";
  let createdAtSelect = "l.created_at";

  const state = one(sp.state);
  const zip = one(sp.zip);
  const category = one(sp.category) ?? one(sp.industry);
  const location = one(sp.location);
  const service = one(sp.service);
  const task = one(sp.task);
  const language: LeadLanguageFilter = ["es", "en"].includes(one(sp.language) ?? "")
    ? one(sp.language) as LeadLanguageFilter
    : "all";
  const channel = ["email", "call", "both", "none"].includes(one(sp.channel) ?? "")
    ? one(sp.channel)!
    : "all";
  const minPainScore = Math.max(0, Math.min(100, Number(one(sp.minPainScore) ?? 0)));
  const maxPageSpeed = one(sp.maxPageSpeed);
  const priorities = (Array.isArray(sp.priority) ? sp.priority : one(sp.priority)?.split(",") ?? [])
    .filter((value): value is LeadPriority => ["critical", "high", "medium", "low"].includes(value));

  if (state) { conditions.push(`l.region = $${idx++}`); values.push(state.toUpperCase()); }
  if (zip) { conditions.push(`l.postal_code = $${idx++}`); values.push(zip); }
  if (category) { conditions.push(`l.category ILIKE $${idx++}`); values.push(`%${category}%`); }
  if (location) { conditions.push(`CONCAT_WS(' ', l.city, l.region, l.postal_code, l.location) ILIKE $${idx++}`); values.push(`%${location}%`); }
  if (minPainScore > 0) { conditions.push(`l.pain_score >= $${idx++}`); values.push(minPainScore); }
  if (priorities.length) { conditions.push(`l.priority = ANY($${idx++}::text[])`); values.push(priorities); }
  if (one(sp.hasWebsite) === "true") conditions.push(`NULLIF(l.website, '') IS NOT NULL`);
  if (one(sp.hasWebsite) === "false") conditions.push(`NULLIF(l.website, '') IS NULL`);
  if (one(sp.hasSsl) === "true") conditions.push(`l.has_ssl = true`);
  if (one(sp.hasSsl) === "false") conditions.push(`l.has_ssl = false`);
  if (maxPageSpeed) { conditions.push(`l.page_speed_score <= $${idx++}`); values.push(Number(maxPageSpeed)); }
  if (service) { conditions.push(`l.recommended_service = $${idx++}`); values.push(service); }
  const emailReady = `(NULLIF(COALESCE(l.owner_email, l.email), '') IS NOT NULL AND l.email_verification_status = 'verified')`;
  const callContactable = `(l.phone_e164 ~ '^\\+[1-9][0-9]{7,14}$')`;
  if (channel === "email") conditions.push(`(${emailReady} AND NOT ${callContactable})`);
  if (channel === "call") conditions.push(`(${callContactable} AND NOT ${emailReady})`);
  if (channel === "both") conditions.push(`(${emailReady} AND ${callContactable})`);
  if (channel === "none") conditions.push(`(NOT ${emailReady} AND NOT ${callContactable})`);
  if (task && /^[0-9a-f-]{36}$/i.test(task)) {
    taskJoin = `JOIN task_leads selected_tl ON selected_tl.lead_id = l.id AND selected_tl.task_id = $${idx++}`;
    values.push(task);
    nameSelect = "selected_tl.business_name_snapshot";
    phoneSelect = "selected_tl.phone_snapshot";
    sourceSelect = "COALESCE(selected_tl.source_snapshot, l.source)";
    createdAtSelect = "selected_tl.captured_at";
  }

  // Keep the language totals scoped to every other active filter so the
  // segmented control previews exactly how many results each option has.
  const languageBaseWhere = `WHERE ${conditions.join(" AND ")}`;
  const languageBaseValues = [...values];
  if (language === "es" || language === "en") {
    conditions.push(leadLanguageConditionSql(language));
  }

  const page = Math.max(1, Number(one(sp.page) ?? 1) || 1);
  const pageSize = 24;
  const offset = (page - 1) * pageSize;
  const sort = one(sp.sort) ?? "pain_score";
  const sortColumn = { pain_score: "l.pain_score", rating: "l.rating", reviews_count: "l.reviews_count", created_at: "l.created_at" }[sort] ?? "l.pain_score";
  const direction = one(sp.direction) === "asc" ? "ASC" : "DESC";
  const where = `WHERE ${conditions.join(" AND ")}`;
  const dataValues = [...values, pageSize, offset];

  const [leadRows, statsRows, languageStatsRows, categories, services, tasks] = await Promise.all([
    db(`
      SELECT l.id, ${nameSelect} AS name, l.category, l.city, l.region, l.postal_code,
             l.website, ${phoneSelect} AS phone, l.phone_e164, l.owner_email,
             l.email_verification_status, l.dnc_status, l.rating, l.reviews_count,
             l.page_speed_score, l.has_ssl, l.tech_stack, l.pain_score, l.pain_signals,
             l.recommended_service, l.priority, l.enrichment_status,
             ${sourceSelect} AS source, ${createdAtSelect} AS created_at,
             ${LEAD_LANGUAGE_SELECT_SQL} AS language
      FROM leads l ${taskJoin} ${where}
      ORDER BY ${sortColumn} ${direction} NULLS LAST, l.id DESC
      LIMIT $${idx++} OFFSET $${idx}
    `, dataValues),
    db(`
      SELECT COUNT(*)::int AS total,
             COALESCE(ROUND(AVG(l.pain_score)), 0)::int AS average_pain,
             COUNT(*) FILTER (WHERE l.priority = 'critical')::int AS critical
      FROM leads l ${taskJoin} ${where}
    `, values),
    db(`
      SELECT
        COUNT(*) FILTER (WHERE ${SPANISH_LANGUAGE_SIGNAL_SQL})::int AS spanish,
        COUNT(*) FILTER (WHERE NOT ${SPANISH_LANGUAGE_SIGNAL_SQL})::int AS english
      FROM leads l ${taskJoin} ${languageBaseWhere}
    `, languageBaseValues),
    // Los desplegables de filtro también se arman por subcuenta: si no, la
    // lista de categorías y servicios delata el inventario de otros clientes.
    db`SELECT DISTINCT split_part(category, ' · ', 1) AS category FROM leads WHERE workspace_id = ${wsId} AND category IS NOT NULL ORDER BY category LIMIT 100`,
    db`SELECT DISTINCT recommended_service FROM leads WHERE workspace_id = ${wsId} AND recommended_service IS NOT NULL ORDER BY recommended_service`,
    db`SELECT id, keyword, location FROM scrape_tasks WHERE workspace_id = ${wsId} ORDER BY created_at DESC LIMIT 50`,
  ]);

  const leads: LeadListItem[] = leadRows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    category: row.category ? String(row.category) : null,
    city: row.city ? String(row.city) : null,
    region: row.region ? String(row.region) : null,
    postal_code: row.postal_code ? String(row.postal_code) : null,
    website: row.website ? String(row.website) : null,
    phone: row.phone ? String(row.phone) : null,
    phone_e164: row.phone_e164 ? String(row.phone_e164) : null,
    owner_email: row.owner_email ? String(row.owner_email) : null,
    email_verification_status: String(row.email_verification_status ?? "unverified") as LeadListItem["email_verification_status"],
    dnc_status: String(row.dnc_status ?? "not_checked") as LeadListItem["dnc_status"],
    rating: row.rating == null ? null : Number(row.rating),
    reviews_count: row.reviews_count == null ? null : Number(row.reviews_count),
    page_speed_score: row.page_speed_score == null ? null : Number(row.page_speed_score),
    has_ssl: row.has_ssl == null ? null : Boolean(row.has_ssl),
    tech_stack: jsonStringArray(row.tech_stack),
    pain_score: Number(row.pain_score ?? 0),
    pain_signals: jsonStringArray(row.pain_signals),
    recommended_service: row.recommended_service ? String(row.recommended_service) : null,
    priority: priorityOf(row.priority),
    enrichment_status: ["pending", "processing", "completed", "failed"].includes(String(row.enrichment_status)) ? row.enrichment_status as LeadListItem["enrichment_status"] : "pending",
    language: row.language === "es" ? "es" : "en",
    source: row.source ? String(row.source) : null,
    created_at: row.created_at ? String(row.created_at) : null,
  }));
  const stats = statsRows[0] ?? { total: 0, average_pain: 0, critical: 0 };
  const total = Number(stats.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const languageStats = languageStatsRows[0] ?? { spanish: 0, english: 0 };
  const spanishCount = Number(languageStats.spanish ?? 0);
  const englishCount = Number(languageStats.english ?? 0);
  const view = one(sp.view) === "grid" ? "grid" : "table";
  const advancedFilterCount = [
    state, zip, category, location, service, task, maxPageSpeed,
    minPainScore > 0 ? String(minPainScore) : undefined,
    channel !== "all" ? channel : undefined,
    one(sp.hasWebsite), one(sp.hasSsl), priorities.length ? priorities.join(",") : undefined,
  ].filter(Boolean).length;
  const hasFilters = language !== "all" || advancedFilterCount > 0;
  const exportParams = new URLSearchParams();
  Object.entries(sp).forEach(([key, value]) => {
    if (key === "page" || key === "view") return;
    if (Array.isArray(value)) value.forEach((item) => exportParams.append(key, item)); else if (value) exportParams.set(key, value);
  });
  const detailQuery = task ? `?task=${encodeURIComponent(task)}` : "";

  const activeFilters: Array<{ label: string; clear: Record<string, string | undefined> }> = [];
  if (category) activeFilters.push({ label: `Categoría: ${category}`, clear: { category: undefined, industry: undefined } });
  if (location) activeFilters.push({ label: `Ubicación: ${location}`, clear: { location: undefined } });
  if (service) activeFilters.push({ label: `Servicio: ${service}`, clear: { service: undefined } });
  if (task) activeFilters.push({ label: "Búsqueda de origen", clear: { task: undefined } });
  if (minPainScore > 0) activeFilters.push({ label: `Score ≥ ${minPainScore}`, clear: { minPainScore: undefined } });
  if (channel !== "all") activeFilters.push({ label: `Canal: ${channel}`, clear: { channel: undefined } });
  if (one(sp.hasWebsite)) activeFilters.push({ label: one(sp.hasWebsite) === "true" ? "Con web" : "Sin web", clear: { hasWebsite: undefined } });
  if (one(sp.hasSsl)) activeFilters.push({ label: one(sp.hasSsl) === "true" ? "Con SSL" : "Sin SSL", clear: { hasSsl: undefined } });
  if (priorities.length) activeFilters.push({ label: `Prioridad: ${priorities.join(", ")}`, clear: { priority: undefined } });

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
          <div className="max-w-3xl">
          <p className="eyebrow">Intelligence workspace · Lead Explorer</p>
          <h1 className="page-title mt-2 text-balance">Decide qué negocios merecen atención.</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">
            Cruza señales, disponibilidad de contacto y contexto comercial sin abandonar la lista.
          </p>
          </div>
          <a href={`/api/leads/export?${exportParams}`} className="btn-secondary shrink-0">
            <Download className="h-4 w-4" strokeWidth={1.8} /> Exportar resultados
          </a>
      </header>

      <WorkflowProgress current="prioritize" />

      <section id="scoring" className="data-panel grid gap-0 overflow-hidden lg:grid-cols-[repeat(3,minmax(120px,0.6fr))_minmax(360px,1.4fr)]" aria-label="Lectura del conjunto filtrado">
        <Metric label="Resultados" value={total} />
        <Metric label="Score promedio" value={Number(stats.average_pain ?? 0)} suffix="/100" />
        <Metric label="Prioridad crítica" value={Number(stats.critical ?? 0)} danger />
        <div className="border-t border-border p-3 lg:border-l lg:border-t-0">
          <div className="mb-2 flex items-center gap-2"><Languages className="h-3.5 w-3.5 text-primary" aria-hidden="true" /><h2 className="eyebrow-muted">Idioma detectado</h2></div>
        <nav className="grid grid-cols-3 border border-border bg-surface-sunken p-0.5" aria-label="Filtrar leads por idioma">
          {([
            ["all", "Todos", spanishCount + englishCount],
            ["es", "Español", spanishCount],
            ["en", "Inglés", englishCount],
          ] as const).map(([value, label, count]) => {
            const active = language === value;
            return (
              <Link
                key={value}
                href={queryHref(sp, { language: value === "all" ? undefined : value, page: "1" })}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-8 items-center justify-center gap-2 rounded-sm px-2 text-xs font-semibold transition-colors duration-fast ${active ? "bg-primary-soft text-primary" : "text-text-tertiary hover:text-foreground"}`}
              >
                {label}<span className="font-mono text-2xs tabular-nums opacity-65">{count}</span>
              </Link>
            );
          })}
        </nav>
        </div>
      </section>

      <details open={advancedFilterCount > 0} className="data-panel group p-3 sm:p-4">
        <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold">
          <span className="flex items-center gap-2"><Filter className="h-4 w-4 text-primary" strokeWidth={1.8} /> Más filtros {advancedFilterCount > 0 && <span className="badge-primary">{advancedFilterCount} activos</span>}</span>
          <span className="text-xs font-normal text-muted-foreground group-open:hidden">Abrir</span>
        </summary>
        <form className="mt-5 grid gap-5" method="get">
          {language !== "all" && <input type="hidden" name="language" value={language} />}
          <input type="hidden" name="view" value={view} />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Field label="Categoría"><select name="category" defaultValue={category ?? ""} className="filter-control"><option value="">Todas</option>{categories.map((item) => <option key={String(item.category)} value={String(item.category)}>{String(item.category)}</option>)}</select></Field>
            <Field label="Ubicación"><input name="location" defaultValue={location} placeholder="Ciudad, estado o ZIP" className="filter-control" /></Field>
            <Field label="Sitio web"><select name="hasWebsite" defaultValue={one(sp.hasWebsite) ?? ""} className="filter-control"><option value="">Cualquiera</option><option value="true">Tiene web</option><option value="false">Sin web</option></select></Field>
            <Field label="SSL"><select name="hasSsl" defaultValue={one(sp.hasSsl) ?? ""} className="filter-control"><option value="">Cualquiera</option><option value="true">SSL activo</option><option value="false">Sin SSL</option></select></Field>
            <Field label={`Pain score mínimo · ${minPainScore}`}><input type="range" name="minPainScore" min="0" max="100" step="10" defaultValue={minPainScore} className="h-10 w-full" /></Field>
            <Field label="Velocidad web"><select name="maxPageSpeed" defaultValue={maxPageSpeed ?? ""} className="filter-control"><option value="">Cualquier velocidad</option><option value="70">Lenta · 70 o menos</option><option value="50">Muy lenta · 50 o menos</option></select></Field>
            <Field label="Servicio recomendado"><select name="service" defaultValue={service ?? ""} className="filter-control"><option value="">Todos</option>{services.map((item) => <option key={String(item.recommended_service)} value={String(item.recommended_service)}>{String(item.recommended_service)}</option>)}</select></Field>
            <Field label="Canal listo"><select name="channel" defaultValue={channel} className="filter-control"><option value="all">Todos</option><option value="email">Solo email</option><option value="call">Solo llamada</option><option value="both">Ambos canales</option><option value="none">Sin canal listo</option></select></Field>
            <Field label="Búsqueda de origen"><select name="task" defaultValue={task ?? ""} className="filter-control"><option value="">Todas</option>{tasks.map((item) => <option key={String(item.id)} value={String(item.id)}>{String(item.keyword)} — {String(item.location)}</option>)}</select></Field>
          </div>
          <fieldset>
            <legend className="label">Prioridad</legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {(["critical", "high", "medium", "low"] as LeadPriority[]).map((priority) => (
                <label key={priority} className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm hover:border-border-strong">
                  <input type="checkbox" name="priority" value={priority} defaultChecked={priorities.includes(priority)} className="h-4 w-4" />
                  {priority === "critical" ? "Crítica" : priority === "high" ? "Alta" : priority === "medium" ? "Media" : "Baja"}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap items-end gap-3 border-t border-border pt-5">
            <Field label="Ordenar por"><select name="sort" defaultValue={sort} className="filter-control min-w-44"><option value="pain_score">Pain score</option><option value="rating">Rating</option><option value="reviews_count">Reseñas</option><option value="created_at">Fecha</option></select></Field>
            <select name="direction" defaultValue={one(sp.direction) ?? "desc"} aria-label="Dirección de orden" className="filter-control w-auto"><option value="desc">Mayor primero</option><option value="asc">Menor primero</option></select>
            <button className="btn-primary"><Search className="h-4 w-4" strokeWidth={1.8} /> Aplicar filtros</button>
            {hasFilters && <Link href="/leads" className="btn-ghost">Limpiar</Link>}
          </div>
        </form>
      </details>

      {activeFilters.length > 0 && (
        <section className="flex flex-wrap items-center gap-2" aria-label="Filtros activos">
          <span className="eyebrow-muted mr-1">Filtros activos</span>
          {activeFilters.map((filter) => (
            <Link key={filter.label} href={queryHref(sp, { ...filter.clear, page: "1" })} className="badge-neutral min-h-7 hover:border-primary/45 hover:text-primary">
              {filter.label}<X className="h-3 w-3" aria-hidden="true" />
            </Link>
          ))}
          <Link href="/leads" className="text-xs font-semibold text-primary hover:text-primary-hover">Limpiar todo</Link>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          <strong className="font-mono text-base text-foreground">{total}</strong> resultados · página {page} de {totalPages}
        </p>
        <div className="inline-flex rounded-lg border border-border bg-surface p-1">
          <Link href={queryHref(sp, { view: "table", page: "1" })} aria-label="Vista de tabla" aria-current={view === "table" ? "true" : undefined} className={`grid h-8 w-8 place-items-center rounded-md ${view === "table" ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}><List className="h-4 w-4" /></Link>
          <Link href={queryHref(sp, { view: "grid", page: "1" })} aria-label="Vista de tarjetas" aria-current={view === "grid" ? "true" : undefined} className={`grid h-8 w-8 place-items-center rounded-md ${view === "grid" ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}><Grid2X2 className="h-4 w-4" /></Link>
        </div>
      </div>

      {leads.length ? (
        <LeadListClient initialLeads={leads} detailQuery={detailQuery} view={view} />
      ) : (
        <EmptyState
          title="No hay leads con estos filtros"
          description="Amplía el rango o inicia una búsqueda nueva para poblar este workspace."
          action={<Link href="/campaigns" className="btn-primary">Nueva búsqueda <ArrowRight className="h-4 w-4" /></Link>}
        />
      )}

      {totalPages > 1 && (
        <nav aria-label="Paginación" className="flex items-center justify-center gap-3">
          {page > 1 ? (
            <Link href={queryHref(sp, { page: String(page - 1) })} className="btn-secondary"><ArrowLeft className="h-4 w-4" /> Anterior</Link>
          ) : <span />}
          {page < totalPages && (
            <Link href={queryHref(sp, { page: String(page + 1) })} className="btn-secondary">Siguiente <ArrowRight className="h-4 w-4" /></Link>
          )}
        </nav>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="label">{label}</span>{children}</label>;
}

function Metric({ label, value, suffix = "", danger = false }: { label: string; value: number; suffix?: string; danger?: boolean }) {
  return (
    <article className="border-b border-border p-3 last:border-b-0 sm:border-b-0 sm:border-r">
      <p className="eyebrow-muted">{label}</p>
      <p className={`mt-1 font-mono text-xl font-semibold tabular-nums ${danger ? "text-danger" : "text-foreground"}`}>{value}{suffix}</p>
    </article>
  );
}
