import Link from "next/link";
import { redirect } from "next/navigation";
import { neon } from "@neondatabase/serverless";
import { ArrowLeft, ArrowRight, Download, Filter, Grid2X2, List, Search, Target, TriangleAlert, UsersRound } from "lucide-react";
import { LeadListClient, type LeadListItem } from "./lead-list-client";
import { getWorkspaceId } from "@/lib/security/session";
import type { LeadPriority } from "@/lib/lead-enrichment";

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

  const state = one(sp.state);
  const zip = one(sp.zip);
  const category = one(sp.category) ?? one(sp.industry);
  const location = one(sp.location);
  const service = one(sp.service);
  const task = one(sp.task);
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
  }

  const page = Math.max(1, Number(one(sp.page) ?? 1) || 1);
  const pageSize = 24;
  const offset = (page - 1) * pageSize;
  const sort = one(sp.sort) ?? "pain_score";
  const sortColumn = { pain_score: "l.pain_score", rating: "l.rating", reviews_count: "l.reviews_count", created_at: "l.created_at" }[sort] ?? "l.pain_score";
  const direction = one(sp.direction) === "asc" ? "ASC" : "DESC";
  const where = `WHERE ${conditions.join(" AND ")}`;
  const dataValues = [...values, pageSize, offset];

  const [leadRows, statsRows, categories, services, tasks] = await Promise.all([
    db(`
      SELECT l.id, ${nameSelect} AS name, l.category, l.city, l.region, l.postal_code,
             l.website, ${phoneSelect} AS phone, l.phone_e164, l.owner_email,
             l.email_verification_status, l.dnc_status, l.rating, l.reviews_count,
             l.page_speed_score, l.has_ssl, l.tech_stack, l.pain_score, l.pain_signals,
             l.recommended_service, l.priority, l.enrichment_status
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
    // Los desplegables de filtro también se arman por subcuenta: si no, la
    // lista de categorías y servicios delata el inventario de otros clientes.
    db`SELECT DISTINCT category FROM leads WHERE workspace_id = ${wsId} AND category IS NOT NULL ORDER BY category LIMIT 100`,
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
  }));
  const stats = statsRows[0] ?? { total: 0, average_pain: 0, critical: 0 };
  const total = Number(stats.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const view = one(sp.view) === "grid" ? "grid" : "table";
  const hasFilters = conditions.length > 1 || Boolean(task);
  const exportParams = new URLSearchParams();
  Object.entries(sp).forEach(([key, value]) => {
    if (key === "page" || key === "view") return;
    if (Array.isArray(value)) value.forEach((item) => exportParams.append(key, item)); else if (value) exportParams.set(key, value);
  });
  const detailQuery = task ? `?task=${encodeURIComponent(task)}` : "";

  return (
    <div className="space-y-7">
      <header className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
        <div><p className="text-xs font-semibold tracking-[0.12em] text-primary">INTELIGENCIA DE OPORTUNIDADES</p><h1 className="mt-3 font-display text-4xl font-semibold leading-none tracking-[-0.055em] sm:text-5xl">Dolor digital, a primera vista.</h1><p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground">Prioriza negocios por señales verificables, enriquece contactos en lote y enfoca tu equipo donde existe una necesidad concreta.</p></div>
        <a href={`/api/leads/export?${exportParams}`} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[0.75rem] border border-border bg-white px-4 text-sm font-semibold hover:-translate-y-0.5 hover:border-primary/40"><Download className="h-4 w-4" /> Exportar CSV</a>
      </header>

      <section className="grid gap-3 sm:grid-cols-3" aria-label="Resumen de leads">
        <StatCard icon={UsersRound} label="Leads filtrados" value={total} />
        <StatCard icon={Target} label="Pain score promedio" value={Number(stats.average_pain ?? 0)} suffix="/100" />
        <StatCard icon={TriangleAlert} label="Críticos" value={Number(stats.critical ?? 0)} danger />
      </section>

      <details open className="group rounded-[1.2rem] border border-border bg-white/[0.72] p-4 sm:p-5">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold"><span className="flex items-center gap-2"><Filter className="h-4 w-4 text-primary" /> Filtros avanzados</span><span className="text-xs text-muted-foreground group-open:hidden">Mostrar</span></summary>
        <form className="mt-4 grid gap-4" method="get">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Field label="Categoría"><select name="category" defaultValue={category ?? ""} className="filter-control"><option value="">Todas</option>{categories.map((item) => <option key={String(item.category)} value={String(item.category)}>{String(item.category)}</option>)}</select></Field>
            <Field label="Ubicación"><input name="location" defaultValue={location} placeholder="Ciudad, estado o ZIP" className="filter-control" /></Field>
            <Field label="Sitio web"><select name="hasWebsite" defaultValue={one(sp.hasWebsite) ?? ""} className="filter-control"><option value="">Cualquiera</option><option value="true">Tiene web</option><option value="false">Sin web</option></select></Field>
            <Field label="SSL"><select name="hasSsl" defaultValue={one(sp.hasSsl) ?? ""} className="filter-control"><option value="">Cualquiera</option><option value="true">SSL activo</option><option value="false">Sin SSL</option></select></Field>
            <Field label="Pain score mínimo"><input type="range" name="minPainScore" min="0" max="100" step="10" defaultValue={minPainScore} className="h-11 w-full accent-[hsl(var(--primary))]" /><span className="text-xs text-muted-foreground">Seleccionado: {minPainScore}/100</span></Field>
            <Field label="Velocidad web"><select name="maxPageSpeed" defaultValue={maxPageSpeed ?? ""} className="filter-control"><option value="">Cualquier velocidad</option><option value="70">Lenta · 70 o menos</option><option value="50">Muy lenta · 50 o menos</option></select></Field>
            <Field label="Servicio recomendado"><select name="service" defaultValue={service ?? ""} className="filter-control"><option value="">Todos</option>{services.map((item) => <option key={String(item.recommended_service)} value={String(item.recommended_service)}>{String(item.recommended_service)}</option>)}</select></Field>
            <Field label="Canal listo"><select name="channel" defaultValue={channel} className="filter-control"><option value="all">Todos</option><option value="email">Solo email</option><option value="call">Solo llamada</option><option value="both">Ambos canales</option><option value="none">Sin canal listo</option></select></Field>
            <Field label="Búsqueda de origen"><select name="task" defaultValue={task ?? ""} className="filter-control"><option value="">Todas</option>{tasks.map((item) => <option key={String(item.id)} value={String(item.id)}>{String(item.keyword)} — {String(item.location)}</option>)}</select></Field>
          </div>
          <fieldset><legend className="text-xs font-semibold text-muted-foreground">Prioridad</legend><div className="mt-2 flex flex-wrap gap-2">{(["critical", "high", "medium", "low"] as LeadPriority[]).map((priority) => <label key={priority} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[0.65rem] border border-border bg-background/60 px-3 text-sm"><input type="checkbox" name="priority" value={priority} defaultChecked={priorities.includes(priority)} className="h-4 w-4 accent-[hsl(var(--primary))]" /> {priority === "critical" ? "Crítica" : priority === "high" ? "Alta" : priority === "medium" ? "Media" : "Baja"}</label>)}</div></fieldset>
          <div className="flex flex-wrap items-end gap-3 border-t border-border pt-4">
            <Field label="Ordenar por"><select name="sort" defaultValue={sort} className="filter-control min-w-44"><option value="pain_score">Pain score</option><option value="rating">Rating</option><option value="reviews_count">Reseñas</option><option value="created_at">Fecha</option></select></Field>
            <select name="direction" defaultValue={one(sp.direction) ?? "desc"} aria-label="Dirección de orden" className="filter-control"><option value="desc">Mayor primero</option><option value="asc">Menor primero</option></select>
            <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[0.7rem] bg-foreground px-5 text-sm font-semibold text-white hover:bg-primary"><Search className="h-4 w-4" /> Aplicar filtros</button>
            {hasFilters && <Link href="/leads" className="inline-flex min-h-11 items-center justify-center px-3 text-sm font-semibold text-muted-foreground hover:text-foreground">Limpiar</Link>}
          </div>
        </form>
      </details>

      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground"><strong className="font-mono text-xl text-foreground">{total}</strong> resultados · página {page} de {totalPages}</p><div className="inline-flex rounded-[0.7rem] border border-border bg-white p-1"><Link href={queryHref(sp, { view: "table", page: "1" })} aria-label="Vista de tabla" aria-current={view === "table" ? "true" : undefined} className={`grid h-10 w-10 place-items-center rounded-[0.5rem] ${view === "table" ? "bg-foreground text-white" : "text-muted-foreground"}`}><List className="h-4 w-4" /></Link><Link href={queryHref(sp, { view: "grid", page: "1" })} aria-label="Vista de tarjetas" aria-current={view === "grid" ? "true" : undefined} className={`grid h-10 w-10 place-items-center rounded-[0.5rem] ${view === "grid" ? "bg-foreground text-white" : "text-muted-foreground"}`}><Grid2X2 className="h-4 w-4" /></Link></div></div>

      {leads.length ? <LeadListClient initialLeads={leads} detailQuery={detailQuery} view={view} /> : <section className="grid min-h-64 place-items-center rounded-[1.2rem] border border-dashed border-border bg-white/[0.45] px-6 text-center"><div><p className="font-display text-xl font-semibold">No hay leads con estos filtros.</p><p className="mt-2 text-sm text-muted-foreground">Amplía el rango o inicia una búsqueda nueva.</p><Link href="/campaigns" className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary">Nueva búsqueda <ArrowRight className="h-4 w-4" /></Link></div></section>}

      {totalPages > 1 && <nav aria-label="Paginación" className="flex items-center justify-center gap-3">{page > 1 ? <Link href={queryHref(sp, { page: String(page - 1) })} className="inline-flex min-h-11 items-center gap-2 rounded-[0.7rem] border border-border bg-white px-4 text-sm font-semibold"><ArrowLeft className="h-4 w-4" /> Anterior</Link> : <span />}{page < totalPages && <Link href={queryHref(sp, { page: String(page + 1) })} className="inline-flex min-h-11 items-center gap-2 rounded-[0.7rem] border border-border bg-white px-4 text-sm font-semibold">Siguiente <ArrowRight className="h-4 w-4" /></Link>}</nav>}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-1.5 text-xs font-semibold text-muted-foreground">{label}{children}</label>;
}

function StatCard({ icon: Icon, label, value, suffix = "", danger = false }: { icon: typeof UsersRound; label: string; value: number; suffix?: string; danger?: boolean }) {
  return <article className="rounded-[1rem] border border-border bg-white/[0.74] p-4"><div className="flex items-center justify-between gap-3"><div><p className="text-xs font-semibold text-muted-foreground">{label}</p><p className={`mt-2 font-mono text-3xl font-semibold tabular-nums ${danger ? "text-red-700" : ""}`}>{value}{suffix}</p></div><span className={`grid h-11 w-11 place-items-center rounded-[0.7rem] ${danger ? "bg-red-50 text-red-700" : "bg-primary/10 text-primary"}`}><Icon className="h-5 w-5" /></span></div></article>;
}
