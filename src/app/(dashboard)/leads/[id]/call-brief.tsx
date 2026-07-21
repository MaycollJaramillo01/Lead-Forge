"use client";

import { useState } from "react";
import { Copy, PhoneCall, Sparkles } from "lucide-react";

interface CallBriefObjection {
  objection: string;
  response: string;
}

interface CallBrief {
  summary: string;
  opener: string;
  needContext: string[];
  valuePitch: string;
  objections: CallBriefObjection[];
  closing: string;
}

function briefToText(brief: CallBrief): string {
  const lines = [
    brief.summary,
    "",
    `Apertura: ${brief.opener}`,
    "",
    "Contexto de la necesidad:",
    ...brief.needContext.map((point) => `- ${point}`),
    "",
    `Propuesta: ${brief.valuePitch}`,
    "",
    "Objeciones probables:",
    ...brief.objections.flatMap((item) => [`- ${item.objection}`, `  → ${item.response}`]),
    "",
    `Cierre: ${brief.closing}`,
  ];
  return lines.join("\n");
}

export function CallBriefPanel({ leadId, hasPhone }: { leadId: string; hasPhone: boolean }) {
  const [brief, setBrief] = useState<CallBrief | null>(null);
  const [raw, setRaw] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function generate() {
    setLoading(true);
    setError(null);
    setCopied(false);
    try {
      const response = await fetch(`/api/leads/${leadId}/call-brief`, {
        method: "POST",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "No se pudo generar el guion");
      setBrief(data.brief ?? null);
      setRaw(data.brief ? null : (data.raw ?? null));
      setNotice(data.notice ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  async function copy() {
    if (!brief) return;
    try {
      await navigator.clipboard.writeText(briefToText(brief));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("No se pudo copiar al portapapeles.");
    }
  }

  return (
    <section className="rounded-[1.2rem] border border-border bg-white/[0.72] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-[0.7rem] bg-primary/10 text-primary">
            <PhoneCall className="h-4 w-4" />
          </span>
          <div>
            <h2 className="font-display text-xl font-semibold tracking-[-0.025em]">Guion para la llamada</h2>
            <p className="text-xs text-muted-foreground">Contexto de la necesidad detectada, listo para el vendedor</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {brief && (
            <button
              type="button"
              onClick={copy}
              className="inline-flex min-h-10 items-center gap-2 rounded-[0.65rem] border border-border bg-white px-3 text-xs font-semibold hover:border-primary/40"
            >
              <Copy className="h-3.5 w-3.5" /> {copied ? "Copiado" : "Copiar"}
            </button>
          )}
          <button
            type="button"
            onClick={generate}
            disabled={loading}
            className="inline-flex min-h-10 items-center gap-2 rounded-[0.65rem] bg-foreground px-3 text-xs font-semibold text-white hover:bg-primary disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Sparkles className={`h-3.5 w-3.5 ${loading ? "animate-pulse" : ""}`} />
            {loading ? "Generando…" : brief || raw ? "Regenerar guion" : "Generar guion"}
          </button>
        </div>
      </div>

      {!hasPhone && !brief && !raw && (
        <p className="mt-4 rounded-[0.7rem] bg-muted/[0.55] p-3 text-xs text-muted-foreground">
          Este lead no tiene teléfono. El guion igual sirve para preparar el contacto por otro canal.
        </p>
      )}

      {error && (
        <p className="mt-4 rounded-[0.7rem] bg-amber-50 p-3 text-sm leading-6 text-amber-800">{error}</p>
      )}

      {brief && (
        <div className="mt-5 space-y-5">
          {brief.summary && <p className="text-sm leading-6 text-muted-foreground">{brief.summary}</p>}

          {brief.opener && (
            <div className="rounded-[0.9rem] border border-primary/20 bg-primary/[0.06] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-primary">Apertura</p>
              <p className="mt-2 text-sm leading-6">{brief.opener}</p>
            </div>
          )}

          {brief.needContext.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Contexto de la necesidad</p>
              <ul className="mt-2 space-y-2">
                {brief.needContext.map((point, index) => (
                  <li key={index} className="flex items-start gap-2 text-sm leading-6">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" /> {point}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {brief.valuePitch && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Propuesta de valor</p>
              <p className="mt-2 text-sm leading-6">{brief.valuePitch}</p>
            </div>
          )}

          {brief.objections.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Objeciones probables</p>
              <div className="mt-2 space-y-3">
                {brief.objections.map((item, index) => (
                  <div key={index} className="rounded-[0.9rem] bg-muted/[0.55] p-4">
                    <p className="text-sm font-semibold">{item.objection}</p>
                    <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{item.response}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {brief.closing && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Cierre sugerido</p>
              <p className="mt-2 text-sm leading-6">{brief.closing}</p>
            </div>
          )}
        </div>
      )}

      {!brief && raw && (
        <pre className="mt-5 whitespace-pre-wrap rounded-[0.9rem] bg-muted/[0.55] p-4 text-sm leading-6">{raw}</pre>
      )}

      {notice && (brief || raw) && (
        <p className="mt-5 border-t border-border pt-4 text-xs leading-5 text-muted-foreground">{notice}</p>
      )}
    </section>
  );
}
