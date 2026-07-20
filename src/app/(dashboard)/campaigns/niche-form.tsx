"use client";

import { useState } from "react";
import { useTaskPolling } from "./task-polling";
import type { SearchCountry } from "./campaign-workspace";

const NICHES = [
  { slug: "cleaning", label: "Cleaning" },
  { slug: "roofing", label: "Roofing" },
  { slug: "contractors", label: "Construcción" },
  { slug: "landscaping", label: "Landscaping" },
];

type NicheStatus = {
  status: "idle" | "queued" | "running" | "done" | "error";
  count?: number;
  taskId?: string;
  error?: string;
};

export function NicheForm({ country }: { country: SearchCountry }) {
  const startTaskPolling = useTaskPolling();
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [results, setResults] = useState<Record<string, NicheStatus>>({});

  const anyRunning = Object.values(results).some((r) =>
    r.status === "queued" || r.status === "running",
  );
  const hasLocation = Boolean(city.trim());

  async function launchNiche(slug: string) {
    if (!hasLocation) return;
    setResults((r) => ({ ...r, [slug]: { status: "running" } }));
    try {
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ industry: slug, city, state, country, provider: "overpass" }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error ?? "Error al ejecutar la tarea");
      }
      const { taskId } = await res.json();
      setResults((r) => ({ ...r, [slug]: { status: "queued", count: 0, taskId } }));
      startTaskPolling(taskId, (task) => {
        setResults((current) => ({
          ...current,
          [slug]: task.status === "completed"
            ? { status: "done", count: Number(task.leads_count ?? 0), taskId }
            : task.status === "error"
              ? { status: "error", taskId, error: task.review_reason ?? "Error" }
              : { status: task.status, count: Number(task.leads_count ?? 0), taskId },
        }));
      }, (error) => {
        setResults((current) => ({
          ...current,
          [slug]: { status: "error", taskId, error: error instanceof Error ? error.message : String(error) },
        }));
      });
    } catch (err) {
      setResults((r) => ({ ...r, [slug]: { status: "error", error: String(err) } }));
    }
  }

  function launchAll() {
    NICHES.forEach((n) => {
      const status = results[n.slug]?.status;
      if (status !== "queued" && status !== "running") launchNiche(n.slug);
    });
  }

  return (
    <div>
      <div className="max-w-2xl">
        <p className="text-xs font-semibold tracking-[0.1em] text-primary">LOTES RÁPIDOS</p>
        <h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.04em]">Cuatro nichos, una ubicación.</h2>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">Ejecuta búsquedas persistentes con OpenStreetMap y priorización comercial.</p>
      </div>

      <div className="mt-7 grid max-w-xl grid-cols-[1fr_6rem] gap-3 text-sm">
        <label><span className="mb-2 block text-xs font-semibold text-muted-foreground">Ciudad</span><input
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder={country === "GB" ? "London" : "Dallas"}
          className="h-12 w-full rounded-[0.75rem] border border-border bg-white px-3 focus:border-primary focus:outline-none"
        /></label>
        <label><span className="mb-2 block text-xs font-semibold text-muted-foreground">{country === "GB" ? "Región" : "Estado"}</span><input
          value={state}
          onChange={(e) => setState(country === "US" ? e.target.value.toUpperCase() : e.target.value)}
          placeholder={country === "GB" ? "Greater London" : "TX"}
          maxLength={country === "GB" ? 100 : 2}
          className="h-12 w-full rounded-[0.75rem] border border-border bg-white px-3 focus:border-primary focus:outline-none"
        /></label>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {NICHES.map((n) => {
          const r = results[n.slug];
          const isRunning = r?.status === "running" || r?.status === "queued";
          const isDone = r?.status === "done";
          const isError = r?.status === "error";
          return (
            <div key={n.slug} className="flex min-h-28 flex-col items-start justify-between gap-3 rounded-[1rem] border border-border bg-white p-4 text-sm">
              <button type="button" onClick={() => launchNiche(n.slug)} disabled={isRunning || !hasLocation} className="w-full text-left disabled:opacity-40">
                <span className="font-display text-lg font-semibold tracking-[-0.025em]">{n.label}</span>
              </button>
              {isRunning && (
                <span className="text-xs text-muted-foreground">{r?.status === "queued" ? "En cola…" : "Analizando…"}</span>
              )}
              {isDone && (
                <a
                  href={`/leads?task=${r.taskId}`}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  {r.count} leads encontrados
                </a>
              )}
              {isError && (
                <span className="text-xs text-red-500">Error al ejecutar</span>
              )}
            </div>
          );
        })}
      </div>

      {!hasLocation && (
        <p className="text-xs text-muted-foreground">
          Ingresa una ciudad para activar las tareas.
        </p>
      )}

      <button
        onClick={launchAll}
        disabled={anyRunning || !hasLocation}
        className="mt-5 min-h-12 rounded-[0.75rem] bg-foreground px-5 text-sm font-semibold text-white hover:-translate-y-0.5 hover:bg-primary disabled:opacity-40"
      >
        {anyRunning ? "Ejecutando lote…" : "Lanzar los cuatro nichos"}
      </button>
    </div>
  );
}
