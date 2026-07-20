import Link from "next/link";
import { neon } from "@neondatabase/serverless";
import { ArrowRight, Download, Filter, Search } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const db = neon(process.env.DATABASE_URL!);
  const sp = await searchParams;
  const conditions: string[] = [];
  const values: unknown[] = [];
  let idx = 1;
  let taskJoin = "";
  let nameSelect = "l.name";
  let phoneSelect = "l.phone";
  let sourceSelect = "l.source";
  let createdAtSelect = "l.created_at";

  conditions.push(`LOWER(COALESCE(l.source, '')) <> 'yelp'`);
  if (sp.state) { conditions.push(`l.region = $${idx++}`); values.push(sp.state); }
  if (sp.zip) { conditions.push(`l.postal_code = $${idx++}`); values.push(sp.zip); }
  if (sp.industry) { conditions.push(`l.category ILIKE $${idx++}`); values.push(`%${sp.industry}%`); }
  if (sp.source) { conditions.push(`l.source = $${idx++}`); values.push(sp.source); }
  if (sp.score) { conditions.push(`l.opportunity_score >= $${idx++}`); values.push(Number(sp.score)); }
  if (sp.service) {
    conditions.push(`l.score_breakdown->>'recommended_service' = $${idx++}`);
    values.push(sp.service);
  }
  if (sp.task) {
    taskJoin = `JOIN task_leads selected_tl
      ON selected_tl.lead_id = l.id AND selected_tl.task_id = $${idx++}`;
    values.push(sp.task);
    nameSelect = "selected_tl.business_name_snapshot";
    phoneSelect = "selected_tl.phone_snapshot";
    sourceSelect = "COALESCE(selected_tl.source_snapshot, l.source)";
    createdAtSelect = "selected_tl.captured_at";
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const leadsQuery = `
    SELECT l.id, ${nameSelect} AS name, l.category, l.city, l.region, l.postal_code,
           l.website, ${phoneSelect} AS phone, l.email, ${sourceSelect} AS source, l.is_active,
           l.opportunity_score, l.website_fit_score, l.ads_fit_score,
           l.contactability_score, l.opportunity_band,
           l.score_breakdown->>'recommended_service' AS recommended_service,
           ${createdAtSelect} AS created_at
    FROM leads l ${taskJoin} ${where}
    ORDER BY l.opportunity_score DESC, l.contactability_score DESC, l.created_at DESC
    LIMIT 200
  `;
  const [leads, sources, tasks] = await Promise.all([
    values.length ? db(leadsQuery, values) : db(leadsQuery),
    db`SELECT DISTINCT source FROM leads ORDER BY source`,
    db`SELECT id, keyword, location FROM scrape_tasks ORDER BY created_at DESC LIMIT 50`,
  ]);

  const exportParams = new URLSearchParams();
  for (const key of ["state", "zip", "industry", "source", "score", "service", "task"] as const) {
    if (sp[key]) exportParams.set(key, sp[key]);
  }
  const exportUrl = `/api/leads/export?${exportParams}`;
  const hasFilters = Boolean(sp.state || sp.zip || sp.industry || sp.source || sp.score || sp.service || sp.task);
  const detailQuery = sp.task ? `?task=${encodeURIComponent(sp.task)}` : "";

  return (
    <div className="space-y-7">
      <header className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-primary">BASE DE OPORTUNIDADES</p>
          <h1 className="mt-3 font-display text-4xl font-semibold leading-none tracking-[-0.055em] sm:text-5xl">Cada lead, listo para decidir.</h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground">Ordenados por necesidad digital, actividad y facilidad de contacto. El score indica probabilidad operativa, no una garantía de compra.</p>
        </div>
        <a href={exportUrl} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[0.75rem] border border-border bg-white px-4 text-sm font-semibold hover:-translate-y-0.5 hover:border-primary/40">
          <Download className="h-4 w-4" strokeWidth={1.8} /> Descargar vista
        </a>
      </header>

      <section className="rounded-[1.2rem] border border-border bg-white/[0.72] p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold"><Filter className="h-4 w-4 text-primary" strokeWidth={1.8} /> Afinar resultados</div>
        <form className="grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-[6rem_7rem_1fr_0.7fr_0.7fr_0.8fr_1.1fr_auto_auto]" method="get">
          <input name="state" defaultValue={sp.state} placeholder="Estado" maxLength={2} aria-label="Estado" className="h-11 rounded-[0.7rem] border border-border bg-background/60 px-3 uppercase focus:border-primary focus:outline-none" />
          <input name="zip" defaultValue={sp.zip} placeholder="ZIP" aria-label="Código ZIP" className="h-11 rounded-[0.7rem] border border-border bg-background/60 px-3 focus:border-primary focus:outline-none" />
          <input name="industry" defaultValue={sp.industry} placeholder="Categoría o señal" aria-label="Categoría" className="h-11 rounded-[0.7rem] border border-border bg-background/60 px-3 focus:border-primary focus:outline-none" />
          <select name="source" defaultValue={sp.source ?? ""} aria-label="Fuente" className="h-11 rounded-[0.7rem] border border-border bg-background/60 px-3 focus:border-primary focus:outline-none">
            <option value="">Todas las fuentes</option>
            {sources.map((source) => <option key={String(source.source)} value={String(source.source)}>{String(source.source)}</option>)}
          </select>
          <select name="score" defaultValue={sp.score ?? ""} aria-label="Score mínimo" className="h-11 rounded-[0.7rem] border border-border bg-background/60 px-3 focus:border-primary focus:outline-none">
            <option value="">Cualquier score</option>
            <option value="70">Hot · 70+</option>
            <option value="50">Warm · 50+</option>
          </select>
          <select name="service" defaultValue={sp.service ?? ""} aria-label="Servicio recomendado" className="h-11 rounded-[0.7rem] border border-border bg-background/60 px-3 focus:border-primary focus:outline-none">
            <option value="">Web o Ads</option>
            <option value="website">Sitio web</option>
            <option value="ads">Campañas Ads</option>
          </select>
          <select name="task" defaultValue={sp.task ?? ""} aria-label="Tarea" className="h-11 min-w-0 rounded-[0.7rem] border border-border bg-background/60 px-3 focus:border-primary focus:outline-none">
            <option value="">Todas las tareas</option>
            {tasks.map((task) => <option key={String(task.id)} value={String(task.id)}>{String(task.keyword)} — {String(task.location)}</option>)}
          </select>
          <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[0.7rem] bg-foreground px-4 font-semibold text-white hover:bg-primary"><Search className="h-4 w-4" /> Filtrar</button>
          {hasFilters && <Link href="/leads" className="inline-flex min-h-11 items-center justify-center rounded-[0.7rem] px-3 font-semibold text-muted-foreground hover:bg-muted hover:text-foreground">Limpiar</Link>}
        </form>
      </section>

      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground"><strong className="font-mono text-xl font-semibold text-foreground">{leads.length}</strong> resultados visibles</p>
        <p className="hidden text-xs text-muted-foreground sm:block">Máximo 200 por vista</p>
      </div>

      {leads.length === 0 ? (
        <section className="grid min-h-64 place-items-center rounded-[1.2rem] border border-dashed border-border bg-white/[0.45] px-6 text-center">
          <div><p className="font-display text-xl font-semibold">No encontramos leads con estos filtros.</p><p className="mt-2 text-sm text-muted-foreground">Prueba una búsqueda más amplia o crea una nueva tarea.</p><Link href="/campaigns" className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-primary">Ir a búsquedas <ArrowRight className="h-4 w-4" /></Link></div>
        </section>
      ) : (
        <>
          <div className="grid gap-3 md:hidden">
            {leads.map((lead) => <LeadCard key={String(lead.id)} lead={lead} detailQuery={detailQuery} />)}
          </div>
          <section className="hidden overflow-hidden rounded-[1.2rem] border border-border bg-white/[0.72] md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1040px] text-sm">
                <thead className="bg-muted/[0.45] text-left text-[11px] font-semibold tracking-[0.08em] text-muted-foreground">
                  <tr><th className="px-6 py-3">NEGOCIO</th><th className="px-6 py-3">SCORE</th><th className="px-6 py-3">SERVICIO</th><th className="px-6 py-3">MERCADO</th><th className="px-6 py-3">CATEGORÍA</th><th className="px-6 py-3">CONTACTO</th><th className="px-6 py-3"><span className="sr-only">Abrir</span></th></tr>
                </thead>
                <tbody className="divide-y divide-border/80">
                  {leads.map((lead) => (
                    <tr key={String(lead.id)} className="group hover:bg-muted/[0.35]">
                      <td className="max-w-xs px-6 py-4"><Link href={`/leads/${lead.id}${detailQuery}`} className="font-semibold group-hover:text-primary">{String(lead.name)}</Link><p className="mt-1 text-xs text-muted-foreground">{lead.website ? "Con sitio web" : "Sin sitio web"}</p></td>
                      <td className="px-6 py-4"><span className={`inline-flex min-w-12 justify-center rounded-[0.45rem] px-2.5 py-1 font-mono text-xs font-semibold ${Number(lead.opportunity_score) >= 70 ? "bg-emerald-50 text-emerald-700" : Number(lead.opportunity_score) >= 50 ? "bg-amber-50 text-amber-800" : "bg-muted text-muted-foreground"}`}>{String(lead.opportunity_score ?? 0)}</span><p className="mt-1 text-[11px] uppercase text-muted-foreground">{String(lead.opportunity_band ?? "cold")}</p></td>
                      <td className="px-6 py-4"><span className="font-semibold">{lead.recommended_service === "ads" ? "Campañas Ads" : "Sitio web"}</span><p className="mt-1 text-[11px] text-muted-foreground">Web {String(lead.website_fit_score ?? 0)} · Ads {String(lead.ads_fit_score ?? 0)}</p></td>
                      <td className="px-6 py-4 text-muted-foreground">{lead.city ? String(lead.city) : "—"}{lead.region ? `, ${lead.region}` : ""}<p className="mt-1 font-mono text-[11px]">{lead.postal_code ? String(lead.postal_code) : ""}</p></td>
                      <td className="max-w-xs px-6 py-4 text-muted-foreground">{lead.category ? String(lead.category) : "—"}</td>
                      <td className="px-6 py-4"><p className="font-mono text-xs">{lead.phone ? String(lead.phone) : "Sin teléfono"}</p><p className={`mt-1 text-xs ${lead.is_active ? "text-primary" : "text-muted-foreground"}`}>{lead.is_active ? "Activo" : "Sin confirmar"}</p></td>
                      <td className="px-6 py-4 text-right"><Link href={`/leads/${lead.id}${detailQuery}`} aria-label={`Abrir ${lead.name}`} className="inline-grid h-9 w-9 place-items-center rounded-[0.6rem] border border-border group-hover:border-primary/40 group-hover:text-primary"><ArrowRight className="h-4 w-4" /></Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function LeadCard({ lead, detailQuery }: { lead: Record<string, unknown>; detailQuery: string }) {
  return (
    <Link href={`/leads/${lead.id}${detailQuery}`} className="rounded-[1rem] border border-border bg-white/[0.72] p-4 active:scale-[0.99]">
      <div className="flex items-start justify-between gap-4"><div><p className="font-semibold">{String(lead.name)}</p><p className="mt-1 text-xs text-muted-foreground">{lead.city ? String(lead.city) : "—"}{lead.region ? `, ${lead.region}` : ""}</p></div><ArrowRight className="h-4 w-4 text-muted-foreground" /></div>
      <p className="mt-4 text-xs leading-5 text-muted-foreground">{lead.category ? String(lead.category) : "Sin categoría"}</p>
      <div className="mt-4 flex items-center justify-between gap-3 text-xs"><span className="rounded-[0.4rem] bg-muted px-2 py-1 font-mono font-semibold">Score {String(lead.opportunity_score ?? 0)}</span><span className="font-semibold text-primary">{lead.recommended_service === "ads" ? "Campañas Ads" : "Sitio web"}</span></div>
    </Link>
  );
}
