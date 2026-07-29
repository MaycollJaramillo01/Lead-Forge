"use client";

import { FormEvent, useState } from "react";
import { LoaderCircle, Send } from "lucide-react";

interface SmartleadResponse {
  error?: string;
  notice?: string;
}

export function SmartleadExportButton() {
  const [campaignId, setCampaignId] = useState("");
  const [limit, setLimit] = useState(200);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState("");

  async function queueSync(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (running) return;

    setRunning(true);
    setNotice("");
    try {
      const response = await fetch("/api/export/smartlead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId, limit }),
      });
      const payload = (await response.json()) as SmartleadResponse;
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not queue Smartlead sync");
      }
      setNotice(payload.notice ?? "Smartlead sync queued.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not queue Smartlead sync");
    } finally {
      setRunning(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={queueSync}>
      <label className="block max-w-md text-xs font-semibold text-white/70">
        Smartlead campaign ID
        <input
          value={campaignId}
          onChange={(event) => setCampaignId(event.target.value)}
          placeholder="e.g. 123456"
          required
          className="mt-1.5 min-h-11 w-full rounded-[0.7rem] border border-white/10 bg-slate-900/50 px-3 text-sm text-white placeholder:text-white/35 outline-none ring-0 transition placeholder:opacity-70 focus:border-white/20 focus:bg-slate-900/70"
        />
      </label>
      <label className="block text-xs font-semibold text-white/70">
        Batch size
        <span className="ml-2 text-[11px] font-normal text-white/45">(leads por lote)</span>
        <input
          type="number"
          min={1}
          max={1000}
          value={limit}
          onChange={(event) => setLimit(Number(event.target.value) || 200)}
          className="mt-1.5 min-h-11 w-32 rounded-[0.7rem] border border-white/10 bg-slate-900/50 px-3 text-sm text-white outline-none ring-0 transition focus:border-white/20 focus:bg-slate-900/70"
        />
      </label>
      <button
        type="submit"
        disabled={running}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[0.7rem] bg-foreground px-4 text-sm font-semibold text-white hover:bg-primary disabled:opacity-60"
      >
        {running ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        {running ? "Queueing..." : "Exportar a Smartlead"}
      </button>
      {notice && (
        <p className="text-xs leading-5 text-white/60" aria-live="polite">
          {notice}
        </p>
      )}
    </form>
  );
}
