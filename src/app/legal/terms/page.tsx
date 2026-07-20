import Link from "next/link";

export const metadata = { title: "Términos de uso · LeadForge" };

export default function TermsPage() {
  return (
    <main id="main-content" className="mx-auto max-w-3xl px-6 py-12 sm:py-20">
      <Link href="/login" className="inline-flex rounded-lg bg-foreground px-3 py-2 font-display text-sm font-bold text-white">LF</Link>
      <div className="mt-12 space-y-6 rounded-[1.5rem] border border-border bg-white/80 p-7 text-sm leading-7 shadow-[0_28px_80px_-60px_rgba(34,49,40,0.5)] sm:p-10">
      <p className="text-xs font-bold tracking-[0.14em] text-primary">LEGAL / USO RESPONSABLE</p>
      <h1 className="font-display text-4xl font-semibold tracking-[-0.04em]">Términos de uso</h1>
      <p>
        LeadForge es una herramienta interna de investigación comercial. El usuario
        es responsable de utilizar los datos de contacto de forma lícita y de respetar
        solicitudes de no contacto y las leyes aplicables.
      </p>
      <h2 className="text-lg font-medium">Contenido de Google Maps</h2>
      <p>
        La búsqueda opcional de Google Places muestra contenido de Google Maps en vivo.
        Ese contenido no se añade a la base de leads ni se exporta. El uso de esta función
        también está sujeto a los{" "}
        <a className="underline" href="https://cloud.google.com/maps-platform/terms" target="_blank" rel="noreferrer">
          Términos de Google Maps Platform
        </a>{" "}
        y a los términos generales de Google.
      </p>
      <h2 className="text-lg font-medium">Lotes persistentes</h2>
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
