"use client";

import { useState } from "react";
import { useTaskPolling } from "./task-polling";
import { COUNTRY_UI, type SearchCountry } from "./campaign-workspace";

/** El lote rápido de España es hospitalidad; el de US/GB, oficios. */
const NICHES_BY_COUNTRY: Record<SearchCountry, Array<{ slug: string; label: string }>> = {
  US: [
    { slug: "cleaning", label: "Cleaning" },
    { slug: "roofing", label: "Roofing" },
    { slug: "contractors", label: "Construcción" },
    { slug: "landscaping", label: "Landscaping" },
  ],
  GB: [
    { slug: "cleaning", label: "Cleaning" },
    { slug: "roofing", label: "Roofing" },
    { slug: "contractors", label: "Construcción" },
    { slug: "landscaping", label: "Landscaping" },
  ],
  ES: [
    { slug: "hotels", label: "Hoteles" },
    { slug: "hostales", label: "Hostales" },
    { slug: "campings", label: "Campings" },
    { slug: "resorts", label: "Resorts" },
  ],
};

type NicheStatus = {
  status: "idle" | "queued" | "running" | "done" | "error";
  count?: number;
  taskId?: string;
  error?: string;
};

export function NicheForm({ country }: { country: SearchCountry }) {
  const ui = COUNTRY_UI[country];
  const NICHES = NICHES_BY_COUNTRY[country];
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
        <p className="eyebrow">Lotes rápidos</p>
        <h2 className="mt-2 font-display text-2xl tracking-[-0.025em]">Cuatro nichos, una ubicación.</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">Ejecuta búsquedas persistentes con OpenStreetMap y priorización comercial.</p>
      </div>

      <div className="mt-6 grid max-w-xl grid-cols-[1fr_7rem] gap-3 text-sm">
        <label><span className="label">Ciudad</span><input
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder={ui.cityPlaceholder}
          className="input"
        /></label>
        <label><span className="label">{ui.regionLabel}</span><input
          value={state}
          onChange={(e) => setState(country === "US" ? e.target.value.toUpperCase() : e.target.value)}
          placeholder={ui.regionPlaceholder}
          maxLength={ui.regionMax}
          className="input"
        /></label>
      </div>

      <div className="data-panel mt-6 divide-y divide-border">
        {NICHES.map((n) => {
          const r = results[n.slug];
          const isRunning = r?.status === "running" || r?.status === "queued";
          const isDone = r?.status === "done";
          const isError = r?.status === "error";
          return (
            <div key={n.slug} className="flex min-h-14 items-center justify-between gap-4 p-3 text-sm">
              <button type="button" onClick={() => launchNiche(n.slug)} disabled={isRunning || !hasLocation} className="min-w-0 flex-1 text-left disabled:opacity-40">
                <span className="font-display text-base tracking-[-0.02em]">{n.label}</span>
              </button>
              <div className="shrink-0">{isRunning && (
                <span className="text-xs text-muted-foreground">{r?.status === "queued" ? "En cola…" : "Analizando…"}</span>
              )}
              {isDone && (
                <a href={`/leads?task=${r.taskId}`} className="text-xs font-semibold text-primary hover:underline">
                  {r.count} leads encontrados
                </a>
              )}
              {isError && <span className="text-xs text-danger">Error al ejecutar</span>}</div>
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
        className="btn-primary mt-5"
      >
        {anyRunning ? "Ejecutando lote…" : "Lanzar los cuatro nichos"}
      </button>
    </div>
  );
}
