"use client";

import { useState } from "react";
import { LoaderCircle, MailPlus } from "lucide-react";

export function EmailBatchButton() {
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState("");

  async function queueBatch() {
    if (running) return;
    setRunning(true);
    setNotice("");
    try {
      const response = await fetch("/api/leads/enrich-email-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ limit: 200 }),
      });
      const payload = await response.json() as { error?: string; notice?: string };
      if (!response.ok) throw new Error(payload.error ?? "No se pudo encolar el batch");
      setNotice(payload.notice ?? "Batch encolado.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "No se pudo encolar el batch");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={queueBatch}
        disabled={running}
        className="inline-flex min-h-12 items-center gap-2 rounded-[0.75rem] bg-[#dce9c9] px-5 text-sm font-semibold text-[#17231c] hover:bg-white disabled:opacity-60"
      >
        {running
          ? <LoaderCircle className="h-4 w-4 animate-spin" />
          : <MailPlus className="h-4 w-4" />}
        {running ? "Encolando…" : "Enriquecer próximos 200"}
      </button>
      {notice && <p className="mt-3 max-w-md text-xs leading-5 text-white/60" aria-live="polite">{notice}</p>}
    </div>
  );
}
