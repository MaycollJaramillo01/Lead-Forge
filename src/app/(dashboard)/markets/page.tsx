import Link from "next/link";
import { ArrowRight, MapPin } from "lucide-react";
import { LATINO_CONSTRUCTION_MARKETS } from "@/lib/markets/latinoConstruction";

export default function MarketsPage() {
  return (
    <div className="space-y-5">
      <header className="grid gap-6 lg:grid-cols-[1fr_20rem] lg:items-end">
        <div>
          <p className="eyebrow">Mapa de prioridad</p>
          <h1 className="page-title mt-2 max-w-3xl">Doce mercados para empezar con intención.</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Selección inicial por tamaño urbano y presencia hispana o latina. Cada ciclo automático recorre cuatro ciudades.</p>
        </div>
        <div className="border-l-2 border-border pl-4 text-sm leading-6 text-muted-foreground">
          Fuente demográfica<br />
          <a href="https://data.census.gov/table/ACSDT1Y2024.B03003" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-foreground hover:text-primary">ACS 2024 · tabla B03003 <ArrowRight className="h-3.5 w-3.5" /></a>
        </div>
      </header>

      <section className="card overflow-hidden">
        <div className="grid bg-ink px-5 py-5 text-ink-foreground sm:grid-cols-[1fr_auto] sm:items-center sm:px-6">
          <div>
            <p className="text-2xs font-semibold uppercase tracking-[0.14em] text-accent">Programa construcción latina</p>
            <h2 className="mt-2 font-display text-xl tracking-[-0.02em]">Rotación completa cada nueve días</h2>
          </div>
          <Link href="/campaigns" className="btn-on-ink mt-4 sm:mt-0">Abrir mesa de búsqueda <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <div className="divide-y divide-border">
          {LATINO_CONSTRUCTION_MARKETS.map((market, index) => (
            <div key={`${market.city}-${market.state}`} className="grid gap-3 px-5 py-3.5 transition-colors duration-fast hover:bg-muted/40 sm:grid-cols-[3rem_1fr_9rem_auto] sm:items-center sm:px-6">
              <span className="font-mono text-xs text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>
              <div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-lg bg-primary-soft text-primary"><MapPin className="h-4 w-4" strokeWidth={1.8} /></span><div><p className="font-medium">{market.city}</p><p className="text-xs text-muted-foreground">{market.state}</p></div></div>
              <span className="text-xs text-muted-foreground">{market.region}</span>
              <Link href="/campaigns" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">Buscar ahora <ArrowRight className="h-3.5 w-3.5" /></Link>
            </div>
          ))}
        </div>
      </section>

      <p className="max-w-3xl text-xs leading-5 text-muted-foreground">La presencia demográfica ayuda a priorizar mercados. Las señales públicas de idioma o audiencia sirven para ordenar oportunidades y nunca confirman el origen o identidad del propietario.</p>
    </div>
  );
}
