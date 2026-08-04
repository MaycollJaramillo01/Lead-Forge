import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { LogoMark } from "@/components/logo";

export default function NotFound() {
  return (
    <main id="main-content" className="grid min-h-dvh place-items-center px-6 py-12">
      <div className="max-w-xl text-center">
        <LogoMark className="mx-auto h-11 w-11" />
        <p className="mt-8 font-mono text-2xs uppercase tracking-[0.16em] text-primary">404 · fuera de ruta</p>
        <h1 className="page-title mt-3">Esta página no forma parte del mapa.</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          Regresa al centro de operaciones para continuar con tu búsqueda.
        </p>
        <Link href="/dashboard" className="btn-primary mt-7">
          <ArrowLeft className="h-4 w-4" /> Volver al resumen
        </Link>
      </div>
    </main>
  );
}
