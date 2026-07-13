import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <main id="main-content" className="grid min-h-dvh place-items-center px-6 py-12">
      <div className="max-w-xl text-center"><p className="font-mono text-sm text-primary">404 / FUERA DE RUTA</p><h1 className="mt-5 font-display text-5xl font-semibold tracking-[-0.06em]">Esta página no forma parte del mapa.</h1><p className="mt-5 text-sm leading-6 text-muted-foreground">Regresa al centro de operaciones para continuar con tu búsqueda.</p><Link href="/dashboard" className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-[0.7rem] bg-foreground px-4 text-sm font-semibold text-white hover:bg-primary"><ArrowLeft className="h-4 w-4" /> Volver al resumen</Link></div>
    </main>
  );
}
