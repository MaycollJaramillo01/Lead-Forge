"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldMinus, ShieldPlus, UserCheck, UserX } from "lucide-react";

type Action = "approve" | "revoke" | "make_admin" | "make_user";

export function UserActions({
  userId,
  approved,
  role,
  isSelf,
}: {
  userId: string;
  approved: boolean;
  role: string;
  isSelf: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function act(action: Action) {
    setLoading(action);
    setError(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ userId, action }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "No se pudo completar la acción");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(null);
    }
  }

  const btn = "inline-flex min-h-9 items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold transition-colors duration-fast disabled:opacity-45";

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex flex-wrap justify-end gap-2">
        {approved ? (
          <button type="button" disabled={loading !== null || isSelf} onClick={() => act("revoke")} className={`${btn} border-danger/30 text-danger hover:bg-danger-soft`}>
            <UserX className="h-3.5 w-3.5" /> Revocar
          </button>
        ) : (
          <button type="button" disabled={loading !== null} onClick={() => act("approve")} className={`${btn} border-primary/30 text-primary hover:bg-primary/5`}>
            <UserCheck className="h-3.5 w-3.5" /> Aprobar
          </button>
        )}
        {role === "admin" ? (
          <button type="button" disabled={loading !== null || isSelf} onClick={() => act("make_user")} className={`${btn} border-border hover:bg-muted`}>
            <ShieldMinus className="h-3.5 w-3.5" /> Quitar admin
          </button>
        ) : (
          <button type="button" disabled={loading !== null} onClick={() => act("make_admin")} className={`${btn} border-border hover:bg-muted`}>
            <ShieldPlus className="h-3.5 w-3.5" /> Hacer admin
          </button>
        )}
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
