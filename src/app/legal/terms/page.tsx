export const metadata = { title: "Términos de uso · LeadForge" };

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-5 px-6 py-12 text-sm leading-6">
      <h1 className="text-2xl font-semibold">Términos de uso</h1>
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
      <p className="text-xs text-muted-foreground">Última actualización: 12 de julio de 2026.</p>
    </main>
  );
}
