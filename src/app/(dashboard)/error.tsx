"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";

export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section role="alert" className="state-panel min-h-[22rem]">
      <div className="max-w-md">
        <TriangleAlert className="mx-auto h-7 w-7 text-danger" aria-hidden="true" />
        <p className="eyebrow mt-4">Interrupción operativa</p>
        <h1 className="section-title mt-2">No se pudo cargar este workspace</h1>
        <p className="mt-2 text-sm leading-6 text-text-secondary">La operación no cambió. Reintenta la lectura o vuelve desde la navegación principal.</p>
        <button type="button" onClick={reset} className="btn-primary mt-5"><RotateCcw className="h-4 w-4" /> Reintentar</button>
      </div>
    </section>
  );
}
