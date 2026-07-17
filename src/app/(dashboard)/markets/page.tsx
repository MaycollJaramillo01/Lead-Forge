import Link from "next/link";
import { ArrowRight, MapPin } from "lucide-react";
import { LATINO_CONSTRUCTION_MARKETS } from "@/lib/markets/latinoConstruction";

export default function MarketsPage() {
  return (
    <div className="space-y-9">
      <header className="grid gap-6 lg:grid-cols-[1fr_22rem] lg:items-end">
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-primary">MAPA DE PRIORIDAD</p>
          <h1 className="mt-3 max-w-3xl font-display text-4xl font-semibold leading-none tracking-[-0.055em] sm:text-5xl">Doce mercados para empezar con intención.</h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground">Selección inicial por tamaño urbano y presencia hispana o latina. Cada ciclo automático recorre cuatro ciudades.</p>
        </div>
        <div className="border-l border-border pl-5 text-sm leading-6 text-muted-foreground">
          Fuente demográfica<br />
          <a href="https://data.census.gov/table/ACSDT1Y2024.B03003" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-foreground hover:text-primary">ACS 2024 · tabla B03003 <ArrowRight className="h-3.5 w-3.5" /></a>
        </div>
      </header>

      <section className="overflow-hidden rounded-[1.25rem] border border-border bg-white/[0.72]">
        <div className="grid border-b border-border bg-[#17231c] px-5 py-6 text-white sm:grid-cols-[1fr_auto] sm:items-center sm:px-7">
          <div><p className="text-xs font-semibold tracking-[0.1em] text-[#b8d49d]">PROGRAMA CONSTRUCCIÓN LATINA</p><h2 className="mt-2 font-display text-2xl font-semibold tracking-[-0.035em]">Rotación completa cada nueve días</h2></div>
          <Link href="/campaigns" className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-[0.7rem] bg-[#dce9c9] px-4 text-sm font-semibold text-[#17231c] hover:bg-white sm:mt-0">Abrir mesa de búsqueda <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <div className="divide-y divide-border/80">
          {LATINO_CONSTRUCTION_MARKETS.map((market, index) => (
            <div key={`${market.city}-${market.state}`} className="grid gap-3 px-5 py-4 hover:bg-muted/[0.35] sm:grid-cols-[3.5rem_1fr_9rem_auto] sm:items-center sm:px-7">
              <span className="font-mono text-xs text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>
              <div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-[0.65rem] bg-primary/10 text-primary"><MapPin className="h-4 w-4" strokeWidth={1.8} /></span><div><p className="font-semibold">{market.city}</p><p className="text-xs text-muted-foreground">{market.state}</p></div></div>
              <span className="text-xs font-medium text-muted-foreground">{market.region}</span>
              <Link href="/campaigns" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-foreground">Buscar ahora <ArrowRight className="h-3.5 w-3.5" /></Link>
            </div>
          ))}
        </div>
      </section>

      <p className="max-w-3xl text-xs leading-5 text-muted-foreground">La presencia demográfica ayuda a priorizar mercados. Las señales públicas de idioma o audiencia sirven para ordenar oportunidades y nunca confirman el origen o identidad del propietario.</p>
    </div>
  );
}
