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
      <div className="rounded-md border border-border bg-input px-3 py-2.5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">Workspace activo</p>
        <p className="mt-1 truncate text-sm font-medium text-foreground">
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
        className="flex w-full items-center gap-2.5 rounded-md border border-border bg-input px-3 py-2.5 text-left hover:border-border-strong hover:bg-surface-2 disabled:opacity-60"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
            Workspace activo
          </span>
          <span className="mt-1 block truncate text-sm font-medium text-foreground">
            {pending ? "Cambiando…" : active?.name ?? "Elegir"}
          </span>
        </span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.5} />
      </button>

      {open && (
        <ul
          role="listbox"
          className="absolute left-0 top-full z-dropdown mt-2 max-h-72 w-full overflow-y-auto rounded-md border border-border-strong bg-surface-2 p-1.5 shadow-pop"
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
                  className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-left text-sm transition-colors duration-fast ${
                    selected ? "bg-surface-3 text-foreground" : "text-secondary hover:bg-surface-3 hover:text-foreground"
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate font-medium">{workspace.name}</span>
                  {selected && <Check className="h-3.5 w-3.5 shrink-0 text-primary" strokeWidth={2} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {error && <p className="mt-1.5 px-1 text-2xs text-danger">{error}</p>}
    </div>
  );
}
