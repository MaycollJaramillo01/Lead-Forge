"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, MailPlus } from "lucide-react";

const SIZES = [100, 200, 500] as const;

/**
 * Encola el enriquecimiento de email de TODAS las subcuentas: el presupuesto de
 * Hunter es uno solo para la agencia, así que el lote se reparte entre ellas en
 * vez de gastarse entero en la subcuenta que está mirando el panel.
 *
 * `pending` es el conteo de la subcuenta activa y sirve de contexto, no de tope:
 * el botón queda habilitado aunque acá no queden candidatos, porque el trabajo
 * puede tener material en otra subcuenta.
 *
 * No reserva nada. Reservar mueve `outreach_status` y deja al lead atado al
 * canal email, así que esa decisión sigue viviendo en el botón de export.
 */
export function EmailBatchButton({
  workspaceName,
  pending,
}: {
  workspaceName: string;
  pending: number;
}) {
  const router = useRouter();
  const [limit, setLimit] = useState<number>(200);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState("");
  const [failed, setFailed] = useState(false);

  async function queueBatch() {
    if (running) return;
    setRunning(true);
    setNotice("");
    setFailed(false);
    try {
      const response = await fetch("/api/leads/enrich-email-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ limit }),
      });
      const payload = await response.json() as { error?: string; notice?: string };
      if (!response.ok) throw new Error(payload.error ?? "No se pudo encolar el batch");
      setNotice(payload.notice ?? "Batch encolado.");
      router.refresh();
    } catch (error) {
      setFailed(true);
      setNotice(error instanceof Error ? error.message : "No se pudo encolar el batch");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border border-white/[0.12] bg-white/[0.05] p-1" role="radiogroup" aria-label="Tamaño del lote">
          {SIZES.map((size) => (
            <button
              key={size}
              type="button"
              role="radio"
              aria-checked={limit === size}
              onClick={() => setLimit(size)}
              className={`min-h-8 rounded-md px-3 font-mono text-xs font-semibold transition-colors duration-fast ${
                limit === size ? "bg-ink-foreground text-ink" : "text-ink-muted hover:text-ink-foreground"
              }`}
            >
              {size}
            </button>
          ))}
        </div>

        <button type="button" onClick={queueBatch} disabled={running} className="btn-on-ink">
          {running ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <MailPlus className="h-4 w-4" />}
          {running ? "Encolando…" : `Enriquecer próximos ${limit}`}
        </button>
      </div>

      <p className="mt-3 max-w-md text-xs leading-5 text-ink-muted">
        Lote de agencia: reparte los {limit} entre subcuentas según la cuota de Hunter de cada una.
        {pending > 0
          ? ` En ${workspaceName} hay ${pending.toLocaleString("es-MX")} candidatos con sitio web y sin email verificado.`
          : ` En ${workspaceName} no quedan candidatos, pero el lote puede encontrar material en otra subcuenta.`}
      </p>

      {notice && (
        <p className={`mt-2 max-w-md text-xs leading-5 ${failed ? "text-warning" : "text-accent"}`} aria-live="polite">
          {notice}
          {!failed && " El trabajo corre en segundo plano: los contadores de arriba suben conforme avanza."}
        </p>
      )}
    </div>
  );
}
