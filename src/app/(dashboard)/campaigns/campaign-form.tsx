"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { INDUSTRIES } from "@/lib/industry/map";
import { useTaskPolling } from "./task-polling";
import type { SearchCountry } from "./campaign-workspace";

export function CampaignForm({ country }: { country: SearchCountry }) {
  const router = useRouter();
  const startTaskPolling = useTaskPolling();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{
    leadsCount: number;
    taskId: string;
    status: "queued" | "running" | "completed";
  } | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    const fd = new FormData(e.currentTarget);
    const body: Record<string, unknown> = {
      industry: fd.get("industry"),
      country,
    };
    for (const k of ["state", "city", "zip", "county"]) {
      const v = (fd.get(k) as string)?.trim();
      if (v) body[k] = v;
    }
    const radius = (fd.get("radiusKm") as string)?.trim();
    if (radius) body.radiusKm = Number(radius);

    const res = await fetch("/api/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setSubmitting(false);
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      setError(j.error === "validation" ? "Revisa los campos (necesitas ciudad, ZIP o centro+radio)." : `Error: ${j.error ?? "Intenta de nuevo."}`);
      return;
    }
    const { taskId } = await res.json();
    setSuccess({ leadsCount: 0, taskId, status: "queued" });
    (e.target as HTMLFormElement).reset();
    router.refresh();
    startTaskPolling(taskId, (task) => {
      if (task.status === "error") {
        setSuccess(null);
        setError(task.review_reason ?? "La búsqueda falló después de reintentar.");
        router.refresh();
        return;
      }
      setSuccess({
        taskId,
        leadsCount: Number(task.leads_count ?? 0),
        status: task.status,
      });
      if (task.status === "completed") router.refresh();
    }, (cause) => setError(cause instanceof Error ? cause.message : String(cause)));
  }

  return (
    <form onSubmit={onSubmit} className="text-sm">
      <div className="mb-6 max-w-2xl">
        <p className="eyebrow">Búsqueda general</p>
        <h2 className="mt-2 font-display text-2xl tracking-[-0.025em]">Explora cualquier nicho por ubicación.</h2>
        <p className="mt-2 leading-6 text-muted-foreground">Usa OpenStreetMap como fuente persistente y limita la búsqueda por ciudad, {country === "GB" ? "región o código postal" : "estado o ZIP"}.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="sm:col-span-2 lg:col-span-1"><span className="label">Industria</span><select name="industry" required className="input">
            {INDUSTRIES.map((i) => <option key={i.slug} value={i.slug}>{i.name}</option>)}
        </select></label>
        <label><span className="label">Ciudad</span><input name="city" placeholder={country === "GB" ? "London" : "Dallas"} className="input" /></label>
        <label><span className="label">{country === "GB" ? "Región" : "Estado"}</span><input name="state" placeholder={country === "GB" ? "Greater London" : "TX"} maxLength={country === "GB" ? 100 : 2} className="input" /></label>
        <label><span className="label">{country === "GB" ? "Código postal" : "ZIP"}</span><input name="zip" placeholder={country === "GB" ? "SW1A 1AA" : "75201"} className="input uppercase" /></label>
        <label><span className="label">Radio</span><input name="radiusKm" placeholder="10 km" inputMode="numeric" className="input" /></label>
      </div>

      {error && <p role="alert" className="alert-danger mt-4">{error}</p>}
      {success && (
        <p className="alert-success mt-4">
          {success.status === "completed"
            ? `${success.leadsCount} oportunidades priorizadas`
            : success.status === "running" ? "Analizando y priorizando negocios…" : "Búsqueda en cola…"}
          {" · "}<a href={`/leads?task=${success.taskId}`} className="font-semibold underline underline-offset-4">Revisar tarea</a>
        </p>
      )}
      <button
        disabled={submitting}
        className="btn-primary mt-6"
      >
        {submitting ? "Encolando búsqueda…" : "Crear búsqueda"}
      </button>
    </form>
  );
}
