"use client";

import { useState } from "react";
import { ExternalLink, Mail, MessageCircle, Search } from "lucide-react";

interface ContactActionsProps {
  leadId: string;
  website: string | null;
  initialEmail: string | null;
  whatsapp: {
    formatValid: boolean;
    e164: string | null;
    waMeUrl: string | null;
    registrationReason: string;
  };
}

export function ContactActions({
  leadId,
  website,
  initialEmail,
  whatsapp,
}: ContactActionsProps) {
  const [email, setEmail] = useState(initialEmail);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function findEmail() {
    setLoading(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/leads/${leadId}/enrich-email`, {
        method: "POST",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "No se pudo analizar el sitio");
      setEmail(data.email ?? null);
      setSourceUrl(data.sourceUrl ?? null);
      setMessage(data.notice ?? null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-6 grid gap-3 border-t border-border pt-5 sm:grid-cols-2">
      <div className="rounded-[0.9rem] bg-muted/45 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Mail className="h-4 w-4 text-primary" /> Correo público
        </div>
        {email ? (
          <div className="mt-3">
            <a href={`mailto:${email}`} className="break-all text-sm font-semibold text-primary hover:underline">
              {email}
            </a>
            {sourceUrl && (
              <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-2 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                Ver evidencia <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={findEmail}
            disabled={loading || !website}
            className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-[0.65rem] bg-foreground px-3 text-xs font-semibold text-white hover:bg-primary disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Search className="h-3.5 w-3.5" />
            {loading ? "Revisando sitio…" : "Buscar correo publicado"}
          </button>
        )}
        {!website && <p className="mt-2 text-xs text-muted-foreground">Sin sitio web para revisar.</p>}
        {message && <p className="mt-3 text-xs leading-5 text-muted-foreground">{message}</p>}
      </div>

      <div className="rounded-[0.9rem] bg-muted/45 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <MessageCircle className="h-4 w-4 text-primary" /> WhatsApp
        </div>
        {whatsapp.formatValid && whatsapp.waMeUrl ? (
          <>
            <a
              href={whatsapp.waMeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-[0.65rem] bg-[#1f8f5f] px-3 text-xs font-semibold text-white hover:bg-[#18734c]"
            >
              Abrir wa.me <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <p className="mt-2 font-mono text-xs text-muted-foreground">{whatsapp.e164}</p>
          </>
        ) : (
          <p className="mt-3 text-xs font-semibold text-amber-700">Formato telefónico inválido</p>
        )}
        <p className="mt-3 text-xs leading-5 text-muted-foreground">{whatsapp.registrationReason}</p>
      </div>
    </div>
  );
}
