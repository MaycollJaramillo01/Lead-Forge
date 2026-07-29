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
    <form className="grid gap-3" onSubmit={queueSync}>
      <label className="text-xs font-semibold text-white/70">
        Smartlead campaign ID
        <input
          value={campaignId}
          onChange={(event) => setCampaignId(event.target.value)}
          placeholder="e.g. 123456"
          required
          className="mt-1.5 min-h-11 w-full rounded-[0.65rem] border border-white/20 bg-[#0f1712] px-3 text-sm text-white placeholder:text-white/35"
        />
      </label>
      <label className="text-xs font-semibold text-white/70">
        Batch size
        <input
          type="number"
          min={1}
          max={1000}
          value={limit}
          onChange={(event) => setLimit(Number(event.target.value) || 200)}
          className="mt-1.5 min-h-11 w-full rounded-[0.65rem] border border-white/20 bg-[#0f1712] px-3 text-sm text-white"
        />
      </label>
      <button
        type="submit"
        disabled={running}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[0.7rem] bg-[#dce9c9] px-4 text-sm font-semibold text-[#17231c] hover:bg-white disabled:opacity-60"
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
