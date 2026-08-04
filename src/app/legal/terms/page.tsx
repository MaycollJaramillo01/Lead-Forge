import Link from "next/link";
import { Logo } from "@/components/logo";

export const metadata = { title: "Términos de uso · LeadForge" };

export default function TermsPage() {
  return (
    <main id="main-content" className="mx-auto max-w-3xl px-6 py-12 sm:py-16">
      <Link href="/login" aria-label="LeadForge — Inicio"><Logo markClassName="h-9 w-9" /></Link>
      <div className="card mt-10 space-y-5 p-6 text-sm leading-7 sm:p-9">
      <p className="eyebrow">Legal / uso responsable</p>
      <h1 className="page-title">Términos de uso</h1>
      <p>
        LeadForge es una herramienta interna de investigación comercial. El usuario
        es responsable de utilizar los datos de contacto de forma lícita y de respetar
        solicitudes de no contacto y las leyes aplicables.
      </p>
      <h2 className="section-title pt-1">Contenido de Google Maps</h2>
      <p>
        La búsqueda opcional de Google Places muestra contenido de Google Maps en vivo.
        Ese contenido no se añade a la base de leads ni se exporta. El uso de esta función
        también está sujeto a los{" "}
        <a className="underline" href="https://cloud.google.com/maps-platform/terms" target="_blank" rel="noreferrer">
          Términos de Google Maps Platform
        </a>{" "}
        y a los términos generales de Google.
      </p>
      <h2 className="section-title pt-1">Lotes persistentes</h2>
      <p>
        La búsqueda de mejor oportunidad también inicia un proceso separado con fuentes
        persistentes. Solo conserva negocios con nombre y teléfono público, mantiene una
        copia histórica de esos campos y muestra la atribución de OpenStreetMap. Los
        teléfonos encontrados en sitios oficiales se limitan a páginas cuyo archivo
        robots.txt permite la revisión.
      </p>
      <p className="text-xs text-muted-foreground">Última actualización: 18 de julio de 2026.</p>
      </div>
    </main>
  );
}
