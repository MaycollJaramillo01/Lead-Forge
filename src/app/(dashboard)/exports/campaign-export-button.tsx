"use client";

import { useState } from "react";
import { Download } from "lucide-react";

export function CampaignExportButton({ href, label }: { href: string; label: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(href, { method: "POST", cache: "no-store" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error ?? "No se pudo crear el export.");
      }
      const blobUrl = URL.createObjectURL(await response.blob());
      const disposition = response.headers.get("content-disposition") ?? "";
      const filename = disposition.match(/filename="([^"]+)"/)?.[1] ?? "leadforge-export.csv";
      const anchor = document.createElement("a");
      anchor.href = blobUrl;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(blobUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-6">
      <button
        type="button"
        disabled={loading}
        onClick={download}
        className="inline-flex min-h-11 items-center gap-2 rounded-[0.7rem] bg-foreground px-4 text-sm font-semibold text-white hover:bg-primary disabled:cursor-wait disabled:opacity-60"
      >
        <Download className="h-4 w-4" /> {loading ? "Preparando…" : label}
      </button>
      {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
    </div>
  );
}
