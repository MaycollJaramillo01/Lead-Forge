import Link from "next/link";
import { ArrowRight, Check, Download, FileSpreadsheet } from "lucide-react";

export default function ExportsPage() {
  return (
    <div className="space-y-9">
      <header>
        <p className="text-xs font-semibold tracking-[0.12em] text-primary">SALIDA DE DATOS</p>
        <h1 className="mt-3 max-w-3xl font-display text-4xl font-semibold leading-none tracking-[-0.055em] sm:text-5xl">Entrega solo lo que vale la pena revisar.</h1>
        <p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground">Filtra la base primero y descarga exactamente la vista que necesitas para tu siguiente paso comercial.</p>
      </header>

      <section className="grid gap-4 lg:grid-cols-[1.12fr_0.88fr]">
        <div className="rounded-[1.25rem] bg-[#17231c] p-6 text-white sm:p-8">
          <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold tracking-[0.1em] text-[#b8d49d]">DISPONIBLE AHORA</p><h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.04em]">Archivo CSV filtrado</h2></div><Download className="h-6 w-6 text-white/40" strokeWidth={1.6} /></div>
          <p className="mt-4 max-w-xl text-sm leading-6 text-white/50">Compatible con Google Sheets, Excel y la mayoría de CRM. La descarga respeta los filtros activos en la base de leads.</p>
          <div className="mt-7 grid gap-2 text-sm text-white/70 sm:grid-cols-2">
            <p className="flex items-center gap-2"><Check className="h-4 w-4 text-[#b8d49d]" /> Columnas normalizadas</p>
            <p className="flex items-center gap-2"><Check className="h-4 w-4 text-[#b8d49d]" /> Fuente y fecha incluidas</p>
          </div>
          <Link href="/leads" className="mt-8 inline-flex min-h-12 items-center gap-2 rounded-[0.75rem] bg-[#dce9c9] px-5 text-sm font-semibold text-[#17231c] hover:bg-white">Elegir leads para exportar <ArrowRight className="h-4 w-4" /></Link>
        </div>

        <div className="rounded-[1.25rem] border border-border bg-white/[0.72] p-6 sm:p-8">
          <FileSpreadsheet className="h-6 w-6 text-primary" strokeWidth={1.6} />
          <h2 className="mt-5 font-display text-2xl font-semibold tracking-[-0.035em]">Próximas conexiones</h2>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">Google Sheets y GoHighLevel permanecen desactivados hasta configurar credenciales y la política DoNotContact.</p>
          <div className="mt-7 divide-y divide-border text-sm">
            <div className="flex items-center justify-between py-4"><span className="font-semibold">Google Sheets</span><span className="text-xs text-muted-foreground">Pendiente</span></div>
            <div className="flex items-center justify-between py-4"><span className="font-semibold">GoHighLevel</span><span className="text-xs text-muted-foreground">Pendiente</span></div>
          </div>
        </div>
      </section>
    </div>
  );
}
