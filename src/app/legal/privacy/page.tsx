import Link from "next/link";
import { Logo } from "@/components/logo";

export const metadata = { title: "Privacidad · LeadForge" };

export default function PrivacyPage() {
  return (
    <main id="main-content" className="mx-auto max-w-3xl px-6 py-12 sm:py-16">
      <Link href="/login" aria-label="LeadForge — Inicio"><Logo markClassName="h-9 w-9" /></Link>
      <div className="card mt-10 space-y-5 p-6 text-sm leading-7 sm:p-9">
      <p className="eyebrow">Legal / privacidad</p>
      <h1 className="page-title">Aviso de privacidad</h1>
      <p>
        LeadForge procesa las búsquedas que introduce el usuario, los registros técnicos
        necesarios para seguridad y control de cuota, y los leads obtenidos de las fuentes
        persistentes identificadas dentro de la aplicación.
      </p>
      <h2 className="section-title pt-1">Google Places</h2>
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
