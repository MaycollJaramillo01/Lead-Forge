"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, CalendarDays, MapPin, ScanSearch } from "lucide-react";
import { LATINO_CONSTRUCTION_MARKETS } from "@/lib/markets/latinoConstruction";
import { getDailyNiche } from "@/lib/markets/dailyNiche";
import { useTaskPolling } from "./task-polling";
import type { SearchCountry } from "./campaign-workspace";

// España no tiene mercados definidos para el nicho del día: se excluye acá para
// que el compilador exija el guard en quien renderiza este componente.
export function DailyNicheSearch({ country }: { country: Exclude<SearchCountry, "ES"> }) {
  const startTaskPolling = useTaskPolling();
  const [marketIndex, setMarketIndex] = useState("0");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    taskId: string;
    leadsCount: number;
    status: "queued" | "running" | "completed";
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const daily = getDailyNiche(country);
  const markets = country === "GB" ? daily.markets : LATINO_CONSTRUCTION_MARKETS;
  const market = markets[Number(marketIndex)] ?? markets[0];
  const busy = loading || result?.status === "queued" || result?.status === "running";

  async function runSearch() {
    setLoading(true);
    setResult(null);
    setError(null);
    try {
      const response = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          industry: daily.industry.slug,
          country,
          city: market.city,
          state: market.state,
          provider: "overpass",
          requirePhone: true,
          dailyNicheKey: daily.key,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "No se pudo iniciar la búsqueda");
      setResult({ taskId: data.taskId, leadsCount: 0, status: "queued" });
      startTaskPolling(data.taskId, (task) => {
        if (task.status === "error") {
          setResult(null);
          setError(task.review_reason ?? "La búsqueda falló después de reintentar.");
          return;
        }
        setResult({
          taskId: data.taskId,
          leadsCount: Number(task.leads_count ?? 0),
          status: task.status,
        });
      }, (cause) => setError(cause instanceof Error ? cause.message : String(cause)));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(18rem,0.85fr)]">
      <div>
        <div className="flex items-center gap-2 text-2xs font-semibold uppercase tracking-[0.14em] text-primary">
          <ScanSearch className="h-4 w-4" strokeWidth={1.8} /> Nicho del día · {daily.key}
        </div>
        <h2 className="mt-3 max-w-2xl font-display text-2xl leading-tight tracking-[-0.025em] sm:text-[1.75rem]">
          Hoy buscamos {daily.industry.name} en {country === "GB" ? "Reino Unido" : "USA"}.
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
          El nicho cambia automáticamente cada día a las 00:00 UTC. Lead Forge ejecuta una búsqueda diaria por país y puedes relanzarla ahora en cualquiera de los mercados disponibles.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {[
            ["01", "Nicho", daily.industry.name],
            ["02", "Frecuencia", "Actualización automática diaria"],
            ["03", "Oportunidad", "Contacto y presencia digital revisables"],
          ].map(([step, label, copy]) => (
            <div key={step} className="border-l-2 border-border pl-3.5">
              <p className="font-mono text-2xs text-primary">{step}</p>
              <p className="mt-1 text-sm font-semibold">{label}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{copy}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="card-ink p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-2xs font-semibold uppercase tracking-[0.14em] text-accent">Nicho activo · {daily.industry.name}</p>
            <p className="mt-1 text-sm text-ink-muted">Próxima rotación: {daily.nextUpdateAt.toISOString().slice(0, 16).replace("T", " ")} UTC</p>
          </div>
          <CalendarDays className="h-5 w-5 text-ink-muted" strokeWidth={1.6} />
        </div>

        <label htmlFor="priority-market" className="mt-6 block text-2xs font-semibold uppercase tracking-[0.08em] text-ink-muted">Mercado prioritario</label>
        <div className="relative mt-2">
          <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <select id="priority-market" value={marketIndex} onChange={(event) => setMarketIndex(event.target.value)} className="h-10 w-full appearance-none rounded-lg border border-white/10 bg-white/[0.06] pl-9 pr-4 text-sm text-ink-foreground outline-none focus:border-accent">
            {markets.map((item, index) => (
              <option key={`${item.city}-${item.state}`} value={index} className="text-foreground">
                {item.city}, {item.state} · {item.region}
              </option>
            ))}
          </select>
        </div>

        <button onClick={runSearch} disabled={busy} className="btn-on-ink mt-4 w-full">
          {busy ? `Procesando ${daily.industry.name}…` : "Ejecutar nicho de hoy"}
          {!busy && <ArrowRight className="h-4 w-4" strokeWidth={1.8} />}
        </button>

        {error && <p role="alert" className="mt-4 rounded-lg border border-danger/25 bg-danger/10 px-3 py-2 text-xs leading-5 text-danger-soft">{error}</p>}
        {result && (
          <div className="mt-4 rounded-lg border border-accent/25 bg-accent/10 p-3 text-sm">
            <p className="font-semibold">
              {result.status === "completed"
                ? `${result.leadsCount} oportunidades priorizadas`
                : result.status === "running" ? "Analizando oportunidades…" : "Búsqueda en cola…"}
            </p>
            <Link href={`/leads?task=${result.taskId}`} className="mt-1 inline-flex items-center gap-1 text-xs text-accent hover:text-ink-foreground">
              Revisar resultados <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
