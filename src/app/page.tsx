import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Crosshair,
  DatabaseZap,
  FileSearch,
  Filter,
  Gauge,
  PanelRightOpen,
  Search,
  Send,
  ShieldCheck,
} from "lucide-react";
import { Logo } from "@/components/logo";

export const metadata: Metadata = {
  title: "Lead Forge — Prospecting Intelligence Platform",
  description: "Discover businesses, enrich missing data, qualify opportunities and prepare them for action from one operational workspace.",
};

const WORKFLOW = [
  { number: "01", label: "Discover", text: "Busca negocios por mercado, nicho y ubicación desde flujos persistentes." },
  { number: "02", label: "Enrich", text: "Completa contexto digital y datos de contacto cuando están disponibles." },
  { number: "03", label: "Qualify", text: "Ordena la operación por score, señales y disponibilidad de canal." },
  { number: "04", label: "Act", text: "Prepara lotes verificados para llamada, email, exportación o sincronización." },
];

export default function Home() {
  return (
    <main id="main-content" className="min-h-dvh overflow-hidden bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1480px] items-center justify-between px-5 sm:px-8 lg:px-12">
          <Link href="/" aria-label="Lead Forge — Inicio"><Logo markClassName="h-8 w-8" /></Link>
          <nav className="hidden items-center gap-7 text-xs font-semibold text-text-secondary md:flex" aria-label="Navegación pública">
            <a href="#product" className="hover:text-foreground">Producto</a>
            <a href="#workflow" className="hover:text-foreground">Flujo</a>
            <a href="#reliability" className="hover:text-foreground">Operación</a>
          </nav>
          <Link href="/login" className="btn-primary h-9 min-h-9 text-xs">Acceder <ArrowRight className="h-3.5 w-3.5" /></Link>
        </div>
      </header>

      <section className="relative border-b border-border">
        <div className="pointer-events-none absolute inset-0 opacity-[0.035] [background-image:linear-gradient(rgba(255,255,255,.65)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.65)_1px,transparent_1px)] [background-size:64px_64px]" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-[1480px] gap-12 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[minmax(0,0.82fr)_minmax(560px,1.18fr)] lg:items-center lg:px-12 lg:py-24">
          <div className="max-w-2xl">
            <p className="eyebrow">Prospecting intelligence platform</p>
            <h1 className="mt-5 font-display text-[clamp(2.75rem,6vw,5.5rem)] font-semibold leading-[0.96] tracking-[-0.055em]">Turn raw business data into sales-ready opportunities.</h1>
            <p className="mt-7 max-w-xl text-base leading-7 text-text-secondary">Descubre negocios, completa datos faltantes, prioriza los prospectos correctos y prepara oportunidades para actuar desde un solo workspace operativo.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/login" className="btn-primary">Acceder a Lead Forge <ArrowRight className="h-4 w-4" /></Link>
              <a href="#product" className="btn-secondary">Explorar la plataforma</a>
            </div>
            <p className="mt-5 text-xs text-text-tertiary">Acceso privado. No se presenta un plan self-service ni pricing no verificado.</p>
          </div>

          <ProductFrame />
        </div>
      </section>

      <section className="border-b border-border bg-surface-sunken" aria-label="Posicionamiento del producto">
        <div className="mx-auto grid max-w-[1480px] divide-y divide-border px-5 sm:px-8 md:grid-cols-4 md:divide-x md:divide-y-0 lg:px-12">
          {["Descubrimiento por mercado", "Contexto y trazabilidad", "Priorización por señales", "Activación con control"].map((item) => <p key={item} className="flex min-h-14 items-center gap-2 px-4 text-xs font-semibold text-text-secondary first:pl-0"><Check className="h-3.5 w-3.5 shrink-0 text-success" />{item}</p>)}
        </div>
      </section>

      <section id="workflow" className="scroll-mt-20 border-b border-border">
        <div className="mx-auto max-w-[1480px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
          <div className="grid gap-8 lg:grid-cols-[0.7fr_1.3fr]">
            <div className="max-w-md"><p className="eyebrow">Operating model</p><h2 className="mt-4 font-display text-4xl leading-tight tracking-[-0.04em] sm:text-5xl">Find. Enrich. Qualify. Act.</h2><p className="mt-5 text-sm leading-6 text-text-secondary">Lead Forge organiza la prospección como una secuencia verificable, no como una colección de herramientas desconectadas.</p></div>
            <ol className="border-y border-border">
              {WORKFLOW.map((step, index) => (
                <li key={step.label} className="grid gap-3 border-b border-border py-5 last:border-b-0 sm:grid-cols-[52px_140px_minmax(0,1fr)] sm:items-baseline">
                  <span className="font-mono text-xs text-primary">{step.number}</span><h3 className="font-display text-xl">{step.label}</h3><p className="text-sm leading-6 text-text-secondary">{step.text}</p>
                  {index < WORKFLOW.length - 1 && <span className="sr-only">Luego</span>}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section id="product" className="scroll-mt-20 border-b border-border bg-surface">
        <div className="mx-auto max-w-[1480px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
          <div className="grid gap-12 lg:grid-cols-[0.72fr_1.28fr] lg:items-start">
            <div className="lg:sticky lg:top-24">
              <p className="eyebrow">Lead Explorer</p>
              <h2 className="mt-4 font-display text-4xl leading-tight tracking-[-0.04em] sm:text-5xl">Search broad. Decide fast.</h2>
              <p className="mt-5 max-w-lg text-sm leading-6 text-text-secondary">Una superficie de trabajo densa para filtrar, comparar, seleccionar y revisar cada lead sin perder el contexto del conjunto.</p>
              <ul className="mt-7 divide-y divide-border border-y border-border">
                {["Filtros de mercado, idioma, score y canal", "Score, señales digitales y contactabilidad en contexto", "Fuente y fecha visibles antes de actuar", "Inspector lateral y dossier completo"].map((item) => <li key={item} className="flex gap-3 py-3 text-sm text-text-secondary"><Crosshair className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{item}</li>)}
              </ul>
            </div>
            <ExplorerDetailFrame />
          </div>
        </div>
      </section>

      <section className="border-b border-border">
        <div className="mx-auto grid max-w-[1480px] px-5 py-20 sm:px-8 lg:grid-cols-2 lg:px-12 lg:py-28">
          <FeatureBand eyebrow="Enrichment" title="Completa contexto sin ocultar el estado." icon={DatabaseZap}>
            Los lotes distinguen entre pendiente, procesando, completado y error. La interfaz mantiene visible qué dato existe, qué falta y qué puede prepararse para contacto.
          </FeatureBand>
          <FeatureBand eyebrow="Scoring & signals" title="La prioridad siempre conserva sus razones." icon={Gauge} border>
            El score convive con señales de dolor digital, fit, contactabilidad y servicio recomendado para que el operador pueda revisar la evidencia antes de decidir.
          </FeatureBand>
        </div>
      </section>

      <section className="border-b border-border bg-ink text-ink-foreground">
        <div className="mx-auto grid max-w-[1480px] gap-10 px-5 py-20 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:px-12 lg:py-28">
          <div><p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-accent">Action layer</p><h2 className="mt-4 max-w-xl font-display text-4xl leading-tight tracking-[-0.04em] sm:text-5xl">De la lista al siguiente movimiento, con controles visibles.</h2></div>
          <div className="divide-y divide-white/10 border-y border-white/10">
            <ActionRow icon={ShieldCheck} title="Readiness por canal" text="Email verificado, depuración DNC, formato telefónico y zona horaria permanecen visibles antes de exportar." />
            <ActionRow icon={Send} title="Activación existente" text="Prepara CSVs o usa los flujos de Smartlead disponibles desde el mismo entorno." />
            <ActionRow icon={FileSearch} title="Trazabilidad antes del contacto" text="Fuente, búsqueda y captura acompañan al registro para facilitar la revisión operativa." />
          </div>
        </div>
      </section>

      <section id="reliability" className="scroll-mt-20 border-b border-border">
        <div className="mx-auto grid max-w-[1480px] gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:px-12 lg:py-28">
          <div><p className="eyebrow">Reliability</p><h2 className="mt-4 font-display text-4xl leading-tight tracking-[-0.04em]">Una operación seria necesita límites claros.</h2></div>
          <dl className="grid border border-border sm:grid-cols-2">
            <ReliabilityItem term="Workspace scope" detail="Las vistas operativas y consultas de producto se acotan al workspace activo." />
            <ReliabilityItem term="Explicit states" detail="Carga, vacío, error, bloqueo y procesamiento se comunican sin ambigüedad." />
            <ReliabilityItem term="Source context" detail="Los registros conservan trazabilidad de captura y contexto de búsqueda." />
            <ReliabilityItem term="Operator control" detail="Las decisiones de enriquecimiento, selección y activación permanecen visibles." />
          </dl>
        </div>
      </section>

      <section className="mx-auto max-w-[1480px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
        <div className="grid gap-8 border-l-2 border-primary py-2 pl-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div><p className="eyebrow">Prospecting intelligence for operators</p><h2 className="mt-4 max-w-3xl font-display text-4xl leading-tight tracking-[-0.04em] sm:text-5xl">Abre un entorno construido para decidir, no para decorar datos.</h2></div>
          <Link href="/login" className="btn-primary self-start lg:self-end">Acceder a Lead Forge <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </section>

      <footer className="border-t border-border bg-surface-sunken">
        <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-5 px-5 py-8 sm:px-8 lg:px-12">
          <Logo markClassName="h-8 w-8" subtitle="Prospecting intelligence" />
          <nav className="flex gap-5 text-xs text-text-tertiary" aria-label="Legal"><Link href="/legal/privacy" className="hover:text-foreground">Privacidad</Link><Link href="/legal/terms" className="hover:text-foreground">Términos</Link><Link href="/login" className="hover:text-foreground">Acceso</Link></nav>
        </div>
      </footer>
    </main>
  );
}

function ProductFrame() {
  return (
    <div className="relative border border-border bg-surface shadow-xl" aria-label="Representación estructural de Lead Explorer con datos ocultos">
      <div className="flex h-11 items-center justify-between border-b border-border px-3"><div className="flex items-center gap-2"><span className="h-5 w-5 rounded-sm bg-primary" /><span className="text-xs font-semibold">Lead Explorer</span></div><span className="badge-neutral">Datos ocultos</span></div>
      <div className="grid min-h-[420px] grid-cols-[54px_minmax(0,1fr)] sm:grid-cols-[150px_minmax(0,1fr)]">
        <div className="border-r border-border bg-surface-sunken p-2.5"><div className="mb-5 hidden h-7 border border-border bg-surface sm:block" />{[Search, Crosshair, DatabaseZap, Send].map((Icon, index) => <div key={index} className={`mb-1 flex h-9 items-center gap-2 border-l-2 px-2 ${index === 1 ? "border-primary bg-primary-soft text-primary" : "border-transparent text-text-tertiary"}`}><Icon className="h-3.5 w-3.5" /><span className="hidden text-[10px] font-semibold sm:inline">{["Descubrir", "Explorar", "Enriquecer", "Activar"][index]}</span></div>)}</div>
        <div className="min-w-0 p-3 sm:p-4"><div className="flex items-center justify-between gap-3"><div><p className="font-mono text-[8px] uppercase tracking-[0.15em] text-primary">Intelligence workspace</p><p className="mt-1 text-sm font-semibold">Lead Explorer</p></div><Filter className="h-4 w-4 text-text-tertiary" /></div><div className="mt-4 grid grid-cols-3 border border-border"><MiniMetric label="Resultados" /><MiniMetric label="Score" /><MiniMetric label="Críticos" /></div><div className="mt-3 border border-border"><div className="grid grid-cols-[1.4fr_.5fr_.8fr] bg-surface-sunken px-2 py-2 font-mono text-[8px] uppercase text-text-tertiary"><span>Negocio</span><span>Score</span><span>Contacto</span></div>{[0, 1, 2, 3].map((row) => <div key={row} className="grid min-h-12 grid-cols-[1.4fr_.5fr_.8fr] items-center border-t border-border px-2"><div><span className="block h-2 w-3/4 bg-text-tertiary/25" /><span className="mt-1.5 block h-1.5 w-1/2 bg-text-tertiary/15" /></div><span className="font-mono text-xs text-text-tertiary">—</span><div className="flex gap-1"><span className="h-5 w-5 border border-border" /><span className="h-5 w-5 border border-border" /></div></div>)}</div></div>
      </div>
      <div className="absolute bottom-0 right-0 top-11 hidden w-[42%] border-l border-border bg-surface-raised p-4 xl:block"><div className="flex items-center justify-between"><p className="font-mono text-[8px] uppercase tracking-[0.14em] text-primary">Lead Inspector</p><PanelRightOpen className="h-3.5 w-3.5" /></div><span className="mt-7 block h-3 w-3/4 bg-text-tertiary/25" /><span className="mt-2 block h-2 w-1/2 bg-text-tertiary/15" /><div className="mt-7 divide-y divide-border border-y border-border">{["Score", "Contacto", "Señales", "Fuente"].map((label) => <div key={label} className="flex justify-between py-3 text-[9px]"><span className="text-text-tertiary">{label}</span><span className="font-mono">—</span></div>)}</div></div>
    </div>
  );
}

function ExplorerDetailFrame() {
  return <div className="border border-border bg-background p-3 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4"><div><p className="font-mono text-[9px] uppercase tracking-[0.14em] text-primary">Filter context</p><p className="mt-1 text-sm font-semibold">Resultados estructurados</p></div><span className="badge-neutral">Interfaz · datos ocultos</span></div><div className="mt-4 grid gap-3 xl:grid-cols-[1fr_300px]"><div className="border border-border"><div className="grid grid-cols-[1.4fr_.5fr_.7fr_.7fr] bg-surface-sunken px-3 py-2 font-mono text-[8px] uppercase text-text-tertiary"><span>Negocio</span><span>Score</span><span>Contexto</span><span>Origen</span></div>{[0, 1, 2, 3, 4, 5].map((row) => <div key={row} className={`grid min-h-14 grid-cols-[1.4fr_.5fr_.7fr_.7fr] items-center border-t border-border px-3 ${row === 1 ? "bg-primary-soft" : ""}`}><div><span className="block h-2 w-3/4 bg-text-tertiary/25" /><span className="mt-1.5 block h-1.5 w-1/2 bg-text-tertiary/15" /></div><span className="font-mono text-xs">—</span><span className="h-5 w-14 border border-border" /><span className="font-mono text-[9px] text-text-tertiary">oculto</span></div>)}</div><div className="border border-border bg-surface-raised p-4"><p className="font-mono text-[9px] uppercase tracking-[0.14em] text-primary">Inspector</p><div className="mt-5 border-b border-border pb-4"><span className="block h-3 w-4/5 bg-text-tertiary/25" /><span className="mt-2 block h-2 w-1/2 bg-text-tertiary/15" /></div><dl className="mt-3 divide-y divide-border">{["Canales", "Lectura operativa", "Señales", "Capturado"].map((label) => <div key={label} className="flex justify-between gap-3 py-3"><dt className="text-[9px] text-text-tertiary">{label}</dt><dd className="font-mono text-[9px]">—</dd></div>)}</dl><span className="mt-4 flex h-8 items-center justify-center bg-primary text-[9px] font-semibold text-primary-foreground">Abrir dossier</span></div></div></div>;
}

function MiniMetric({ label }: { label: string }) {
  return <div className="border-r border-border p-2 last:border-r-0"><p className="font-mono text-[8px] uppercase text-text-tertiary">{label}</p><p className="mt-1 font-mono text-sm">—</p></div>;
}

function FeatureBand({ eyebrow, title, icon: Icon, border = false, children }: { eyebrow: string; title: string; icon: typeof Gauge; border?: boolean; children: React.ReactNode }) {
  return <article className={`py-8 lg:p-10 ${border ? "border-t border-border lg:border-l lg:border-t-0" : "lg:pl-0"}`}><Icon className="h-5 w-5 text-primary" /><p className="eyebrow mt-6">{eyebrow}</p><h2 className="mt-3 max-w-xl font-display text-3xl leading-tight tracking-[-0.035em]">{title}</h2><p className="mt-5 max-w-xl text-sm leading-6 text-text-secondary">{children}</p></article>;
}

function ActionRow({ icon: Icon, title, text }: { icon: typeof Send; title: string; text: string }) {
  return <div className="grid gap-3 py-5 sm:grid-cols-[24px_190px_minmax(0,1fr)] sm:items-start"><Icon className="h-4 w-4 text-accent" /><h3 className="text-sm font-semibold">{title}</h3><p className="text-sm leading-6 text-ink-muted">{text}</p></div>;
}

function ReliabilityItem({ term, detail }: { term: string; detail: string }) {
  return <div className="border-b border-r border-border p-5"><dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">{term}</dt><dd className="mt-3 text-sm leading-6 text-text-secondary">{detail}</dd></div>;
}
