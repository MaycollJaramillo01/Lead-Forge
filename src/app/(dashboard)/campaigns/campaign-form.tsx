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
      <div className="mb-7 max-w-2xl">
        <p className="text-xs font-semibold tracking-[0.1em] text-primary">BÚSQUEDA GENERAL</p>
        <h2 className="mt-3 font-display text-3xl font-semibold tracking-[-0.04em]">Explora cualquier nicho por ubicación.</h2>
        <p className="mt-3 leading-6 text-muted-foreground">Usa OpenStreetMap como fuente persistente y limita la búsqueda por ciudad, {country === "GB" ? "región o código postal" : "estado o ZIP"}.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="sm:col-span-2 lg:col-span-1"><span className="mb-2 block text-xs font-semibold text-muted-foreground">Industria</span><select name="industry" required className="h-12 w-full rounded-[0.75rem] border border-border bg-white px-3 focus:border-primary focus:outline-none">
            {INDUSTRIES.map((i) => <option key={i.slug} value={i.slug}>{i.name}</option>)}
        </select></label>
        <label><span className="mb-2 block text-xs font-semibold text-muted-foreground">Ciudad</span><input name="city" placeholder={country === "GB" ? "London" : "Dallas"} className="h-12 w-full rounded-[0.75rem] border border-border bg-white px-3 focus:border-primary focus:outline-none" /></label>
        <label><span className="mb-2 block text-xs font-semibold text-muted-foreground">{country === "GB" ? "Región" : "Estado"}</span><input name="state" placeholder={country === "GB" ? "Greater London" : "TX"} maxLength={country === "GB" ? 100 : 2} className="h-12 w-full rounded-[0.75rem] border border-border bg-white px-3 focus:border-primary focus:outline-none" /></label>
        <label><span className="mb-2 block text-xs font-semibold text-muted-foreground">{country === "GB" ? "Código postal" : "ZIP"}</span><input name="zip" placeholder={country === "GB" ? "SW1A 1AA" : "75201"} className="h-12 w-full rounded-[0.75rem] border border-border bg-white px-3 uppercase focus:border-primary focus:outline-none" /></label>
        <label><span className="mb-2 block text-xs font-semibold text-muted-foreground">Radio</span><input name="radiusKm" placeholder="10 km" inputMode="numeric" className="h-12 w-full rounded-[0.75rem] border border-border bg-white px-3 focus:border-primary focus:outline-none" /></label>
      </div>

      {error && <p role="alert" className="mt-4 rounded-[0.7rem] bg-red-50 px-3 py-2 text-red-700">{error}</p>}
      {success && (
        <p className="mt-4 rounded-[0.7rem] bg-[#edf4e5] px-3 py-2 text-[#31543f]">
          {success.status === "completed"
            ? `${success.leadsCount} oportunidades priorizadas`
            : success.status === "running" ? "Analizando y priorizando negocios…" : "Búsqueda en cola…"}
          {" · "}<a href={`/leads?task=${success.taskId}`} className="font-semibold underline underline-offset-4">Revisar tarea</a>
        </p>
      )}
      <button
        disabled={submitting}
        className="mt-6 min-h-12 rounded-[0.75rem] bg-foreground px-5 font-semibold text-white hover:-translate-y-0.5 hover:bg-primary active:translate-y-0 disabled:opacity-50"
      >
        {submitting ? "Encolando búsqueda…" : "Crear búsqueda"}
      </button>
    </form>
  );
}
