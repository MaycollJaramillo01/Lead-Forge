"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronsUpDown } from "lucide-react";
import { switchWorkspace } from "@/app/actions/switch-workspace";
import type { WorkspaceRef } from "@/lib/workspaces";

export function WorkspaceSwitcher({
  workspaces,
  activeId,
}: {
  workspaces: WorkspaceRef[];
  activeId: string;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const boxRef = useRef<HTMLDivElement>(null);

  const active = workspaces.find((workspace) => workspace.id === activeId);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  // Una sola subcuenta: no hay nada entre qué elegir, se muestra el nombre.
  if (workspaces.length < 2) {
    return (
      <div className="rounded-[0.9rem] border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5">
        <p className="text-[10px] font-semibold tracking-[0.14em] text-white/[0.3]">SUBCUENTA</p>
        <p className="mt-1 truncate text-[0.8125rem] font-semibold text-white">
          {active?.name ?? "Sin asignar"}
        </p>
      </div>
    );
  }

  function select(id: string) {
    if (id === activeId) return setOpen(false);
    setError(null);
    startTransition(async () => {
      const result = await switchWorkspace(id);
      if (result.error) {
        setError(result.error);
        return;
      }
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={pending}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 rounded-[0.9rem] border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5 text-left transition-colors duration-200 hover:bg-white/[0.06] disabled:opacity-60"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] font-semibold tracking-[0.14em] text-white/[0.3]">
            SUBCUENTA
          </span>
          <span className="mt-1 block truncate text-[0.8125rem] font-semibold text-white">
            {pending ? "Cambiando…" : active?.name ?? "Elegir"}
          </span>
        </span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-white/[0.35]" strokeWidth={1.5} />
      </button>

      {open && (
        <ul
          role="listbox"
          className="absolute left-0 top-full z-50 mt-2 max-h-72 w-full overflow-y-auto rounded-[0.9rem] border border-white/[0.1] bg-[#16241d] p-1.5 shadow-[0_24px_48px_-20px_rgba(0,0,0,0.8)]"
        >
          {workspaces.map((workspace) => {
            const selected = workspace.id === activeId;
            return (
              <li key={workspace.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => select(workspace.id)}
                  className={`flex w-full items-center gap-2.5 rounded-[0.65rem] px-3 py-2.5 text-left text-[0.8125rem] transition-colors duration-150 ${
                    selected ? "bg-white/[0.1] text-white" : "text-white/70 hover:bg-white/[0.06] hover:text-white"
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate font-medium">{workspace.name}</span>
                  {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[#9fc47a]" strokeWidth={2} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {error && <p className="mt-1.5 px-1 text-[11px] text-red-300">{error}</p>}
    </div>
  );
}
