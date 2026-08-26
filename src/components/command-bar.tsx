"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Command, Search, X } from "lucide-react";

export interface CommandDestination {
  href: string;
  label: string;
  hint: string;
  group: string;
  keywords?: string;
}

export function CommandBar({ destinations }: { destinations: CommandDestination[] }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("es");
    if (!term) return destinations;
    return destinations.filter((item) =>
      `${item.label} ${item.hint} ${item.group} ${item.keywords ?? ""}`
        .toLocaleLowerCase("es")
        .includes(term),
    );
  }, [destinations, query]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="hidden h-9 min-w-56 items-center gap-2 rounded-md border border-border bg-input px-3 text-left text-xs text-muted-foreground hover:border-border-strong hover:text-secondary md:flex"
      >
        <Search className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">Ir a una superficie</span>
        <kbd className="rounded-xs border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">Ctrl K</kbd>
      </button>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Abrir comandos y navegación"
        aria-haspopup="dialog"
        aria-expanded={open}
        className="btn-ghost h-10 w-10 px-0 md:hidden"
      >
        <Command className="h-4 w-4" aria-hidden="true" />
      </button>

      {open && (
        <div className="fixed inset-0 z-modal grid items-start bg-background/80 px-3 pt-[10vh] sm:px-6" role="presentation" onMouseDown={(event) => {
          if (event.currentTarget === event.target) setOpen(false);
        }}>
          <section role="dialog" aria-modal="true" aria-labelledby="command-title" className="mx-auto w-full max-w-xl overflow-hidden rounded-xl border border-border-strong bg-surface shadow-pop">
            <div className="flex h-14 items-center gap-3 border-b border-border px-4">
              <Search className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.8} aria-hidden="true" />
              <label htmlFor="command-query" className="sr-only">Buscar superficie o acción</label>
              <input
                ref={inputRef}
                id="command-query"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Dashboard, leads, enriquecimiento…"
                className="h-full min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
              />
              <button type="button" onClick={() => setOpen(false)} aria-label="Cerrar comandos" className="btn-ghost h-9 w-9 px-0">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="max-h-[min(28rem,65vh)] overflow-y-auto p-2">
              <h2 id="command-title" className="sr-only">Comandos y navegación de Lead Forge</h2>
              {results.length ? (
                <ul>
                  {results.map((item) => (
                    <li key={`${item.href}-${item.label}`}>
                      <Link href={item.href} onClick={() => setOpen(false)} className="group flex min-h-14 items-center gap-3 rounded-md px-3 hover:bg-surface-2 focus-visible:bg-surface-2">
                        <span className="h-7 w-1 shrink-0 rounded-xs bg-border group-hover:bg-primary" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-foreground">{item.label}</span>
                          <span className="mt-0.5 block truncate text-xs text-muted-foreground">{item.group} · {item.hint}</span>
                        </span>
                        <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="grid min-h-32 place-items-center px-6 text-center">
                  <div>
                    <p className="text-sm font-semibold">No hay una superficie con ese nombre</p>
                    <p className="mt-1 text-xs text-muted-foreground">Busca por módulo, dato o acción disponible.</p>
                  </div>
                </div>
              )}
            </div>
            <div className="flex items-center justify-between border-t border-border bg-input px-4 py-2.5 text-[10px] text-muted-foreground">
              <span>Escribe para filtrar · Esc cierra</span>
              <span className="font-mono uppercase tracking-[0.04em]">Lead Forge command</span>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
