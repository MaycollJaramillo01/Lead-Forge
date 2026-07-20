"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

export function RunAnalysisButton({ leadId, pending }: { leadId: string; pending: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/leads/enrich", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        // force refresca aunque el cache de 7 días siga vigente
        body: JSON.stringify({ leadIds: [leadId], force: !pending }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "No se pudo ejecutar el análisis");
      if (data.failed) throw new Error(data.failures?.[0]?.error ?? "No se pudo ejecutar el análisis");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <button
        type="button"
        onClick={run}
        disabled={loading}
        className="inline-flex min-h-10 items-center gap-2 rounded-[0.65rem] bg-foreground px-3 text-xs font-semibold text-white hover:bg-primary disabled:cursor-not-allowed disabled:opacity-45"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
        {loading ? "Analizando sitio…" : pending ? "Ejecutar análisis" : "Actualizar análisis"}
      </button>
      {error && <p className="max-w-56 text-right text-xs leading-5 text-amber-700">{error}</p>}
    </div>
  );
}
