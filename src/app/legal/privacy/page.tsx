import Link from "next/link";

export const metadata = { title: "Privacidad · LeadForge" };

export default function PrivacyPage() {
  return (
    <main id="main-content" className="mx-auto max-w-3xl px-6 py-12 sm:py-20">
      <Link href="/login" className="inline-flex rounded-lg bg-foreground px-3 py-2 font-display text-sm font-bold text-white">LF</Link>
      <div className="mt-12 space-y-6 rounded-[1.5rem] border border-border bg-white/80 p-7 text-sm leading-7 shadow-[0_28px_80px_-60px_rgba(34,49,40,0.5)] sm:p-10">
      <p className="text-xs font-bold tracking-[0.14em] text-primary">LEGAL / PRIVACIDAD</p>
      <h1 className="font-display text-4xl font-semibold tracking-[-0.04em]">Aviso de privacidad</h1>
      <p>
        LeadForge procesa las búsquedas que introduce el usuario, los registros técnicos
        necesarios para seguridad y control de cuota, y los leads obtenidos de las fuentes
        persistentes identificadas dentro de la aplicación.
      </p>
      <h2 className="text-lg font-medium">Google Places</h2>
      <p>
        Las respuestas de Google Places se muestran de forma temporal y con caché desactivada.
        LeadForge registra el estado y un hash de la solicitud para controlar el consumo, pero
        no guarda ni exporta el contenido de los lugares mostrado en esa búsqueda.
      </p>
      <p>
        Google puede procesar información conforme a su{" "}
        <a className="underline" href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">
          Política de Privacidad
        </a>.
      </p>
      <p className="text-xs text-muted-foreground">Última actualización: 12 de julio de 2026.</p>
      </div>
    </main>
  );
}
