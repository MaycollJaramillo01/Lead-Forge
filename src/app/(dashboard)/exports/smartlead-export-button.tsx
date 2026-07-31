"use client";

import { FormEvent, useEffect, useState } from "react";
import { LoaderCircle, Send } from "lucide-react";

interface SmartleadResponse {
  error?: string;
  notice?: string;
}

interface SmartleadCampaignSummary {
  id: string;
  name: string;
  status: string;
}

interface CampaignsResponse {
  campaigns?: SmartleadCampaignSummary[];
  pendingLeads?: number;
  error?: string;
}

const BATCH_PRESETS = [25, 50, 100, 200, 500, 1000];

export function SmartleadExportButton() {
  const [campaignId, setCampaignId] = useState("");
  const [limit, setLimit] = useState(200);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState("");
  const [campaigns, setCampaigns] = useState<SmartleadCampaignSummary[] | null>(null);
  const [campaignsError, setCampaignsError] = useState("");
  const [loadingCampaigns, setLoadingCampaigns] = useState(true);
  const [manualEntry, setManualEntry] = useState(false);
  const [pendingLeads, setPendingLeads] = useState<number | null>(null);
  const [manualBatchSize, setManualBatchSize] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function loadCampaigns() {
      setLoadingCampaigns(true);
      try {
        const response = await fetch("/api/export/smartlead/campaigns");
        const payload = (await response.json()) as CampaignsResponse;
        if (cancelled) return;
        if (typeof payload.pendingLeads === "number") setPendingLeads(payload.pendingLeads);
        if (!response.ok || !payload.campaigns) {
          setCampaignsError(payload.error ?? "No se pudieron cargar las campañas de Smartlead.");
          setCampaigns([]);
          return;
        }
        setCampaigns(payload.campaigns);
        if (payload.campaigns.length && !campaignId) {
          setCampaignId(payload.campaigns[0]!.id);
        }
      } catch {
        if (!cancelled) {
          setCampaignsError("No se pudieron cargar las campañas de Smartlead.");
          setCampaigns([]);
        }
      } finally {
        if (!cancelled) setLoadingCampaigns(false);
      }
    }
    loadCampaigns();
    return () => {
      cancelled = true;
    };
  }, []);

  const showDropdown = !manualEntry && !loadingCampaigns && !!campaigns && campaigns.length > 0;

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
      <label className="block max-w-sm text-xs font-semibold text-white/70">
        Smartlead campaign
        {loadingCampaigns ? (
          <div className="mt-1.5 flex min-h-11 w-full items-center gap-2 rounded-[0.7rem] border border-[#1f382c] bg-black/20 px-3 text-sm text-white/50">
            <LoaderCircle className="h-4 w-4 animate-spin" /> Cargando campañas...
          </div>
        ) : showDropdown ? (
          <select
            value={campaignId}
            onChange={(event) => setCampaignId(event.target.value)}
            required
            className="mt-1.5 min-h-11 w-full rounded-[0.7rem] border border-[#1f382c] bg-black/20 px-3 text-sm text-white outline-none ring-0 transition focus:border-[#2b4d3c] focus:bg-black/30"
          >
            {campaigns!.map((campaign) => (
              <option key={campaign.id} value={campaign.id} className="bg-[#17231c]">
                {campaign.name} ({campaign.status}) · {campaign.id}
              </option>
            ))}
          </select>
        ) : (
          <input
            value={campaignId}
            onChange={(event) => setCampaignId(event.target.value)}
            placeholder="e.g. 123456"
            required
            className="mt-1.5 min-h-11 w-full rounded-[0.7rem] border border-[#1f382c] bg-black/20 px-3 text-sm text-white placeholder:text-white/35 outline-none ring-0 transition placeholder:opacity-70 focus:border-[#2b4d3c] focus:bg-black/30"
          />
        )}
        {campaignsError && !loadingCampaigns && (
          <span className="mt-1 block text-[0.7rem] font-normal text-amber-300/80">{campaignsError}</span>
        )}
        {!loadingCampaigns && campaigns && campaigns.length > 0 && (
          <button
            type="button"
            onClick={() => setManualEntry((value) => !value)}
            className="mt-1.5 text-[0.7rem] font-normal text-white/45 underline decoration-dotted hover:text-white/70"
          >
            {manualEntry ? "Elegir de la lista" : "Escribir el ID manualmente"}
          </button>
        )}
      </label>
      <div className="block text-xs font-semibold text-white/70">
        Tamaño del lote
        {manualBatchSize ? (
          <input
            type="number"
            min={1}
            max={1000}
            value={limit}
            onChange={(event) => setLimit(Number(event.target.value) || 200)}
            className="mt-1.5 min-h-11 w-[120px] rounded-[0.7rem] border border-[#1f382c] bg-black/20 px-3 text-sm text-white outline-none ring-0 transition focus:border-[#2b4d3c] focus:bg-black/30"
          />
        ) : (
          <div className="mt-1.5 flex flex-wrap gap-2">
            {BATCH_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setLimit(preset)}
                aria-pressed={limit === preset}
                className={`min-h-9 rounded-[0.6rem] border px-3 text-sm font-medium transition ${
                  limit === preset
                    ? "border-[#dce9c9] bg-[#dce9c9] text-[#17231c]"
                    : "border-[#1f382c] bg-black/20 text-white/70 hover:border-[#2b4d3c] hover:bg-black/30"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        )}
        <div className="mt-1.5 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setManualBatchSize((value) => !value)}
            className="text-[0.7rem] font-normal text-white/45 underline decoration-dotted hover:text-white/70"
          >
            {manualBatchSize ? "Elegir un tamaño predefinido" : "Escribir un número personalizado"}
          </button>
          {pendingLeads !== null && (
            <span className="text-[0.7rem] font-normal text-white/45">
              {pendingLeads} leads pendientes de sincronizar
            </span>
          )}
        </div>
      </div>
      <button
        type="submit"
        disabled={running}
        className="inline-flex min-h-12 items-center gap-2 rounded-[0.75rem] bg-[#dce9c9] px-5 text-sm font-semibold text-[#17231c] hover:bg-white disabled:opacity-60"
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
