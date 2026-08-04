"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Download,
  LayoutDashboard,
  Map,
  Menu,
  Plus,
  Search,
  ShieldCheck,
  TrendingUp,
  UsersRound,
  X,
} from "lucide-react";
import { Logo, LogoMark } from "@/components/logo";
import { WorkspaceSwitcher } from "@/components/workspace-switcher";
import type { WorkspaceRef } from "@/lib/workspaces";

const NAV = [
  { href: "/dashboard", label: "Resumen", mobileLabel: "Resumen", hint: "Pulso del sistema", icon: LayoutDashboard },
  { href: "/campaigns", label: "Buscar empresas", mobileLabel: "Buscar", hint: "Crear y revisar búsquedas", icon: Search },
  { href: "/leads", label: "Base de leads", mobileLabel: "Leads", hint: "Filtrar oportunidades", icon: UsersRound },
  { href: "/markets", label: "Mercados", mobileLabel: "Mercados", hint: "Ciudades prioritarias", icon: Map },
  { href: "/exports", label: "Exportar", mobileLabel: "Exportar", hint: "Entregar listas limpias", icon: Download },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({
  children,
  isAdmin = false,
  isOwner = false,
  workspaces = [],
  activeWorkspaceId = "",
}: {
  children: React.ReactNode;
  isAdmin?: boolean;
  isOwner?: boolean;
  workspaces?: WorkspaceRef[];
  activeWorkspaceId?: string;
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  let nav = NAV;
  if (isOwner) {
    nav = [...nav, { href: "/stats", label: "Estadísticas", mobileLabel: "Stats", hint: "Solo tú — meta 2K/día", icon: TrendingUp }];
  }
  if (isAdmin) {
    nav = [...nav, { href: "/admin", label: "Admin", mobileLabel: "Admin", hint: "Usuarios y salud", icon: ShieldCheck }];
  }
  const current = nav.find((item) => isActive(pathname, item.href)) ?? NAV[0];

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  // El menú móvil se cierra solo al navegar: sin esto queda abierto sobre la
  // página nueva porque la ruta cambia sin desmontar el shell.
  useEffect(() => { setMenuOpen(false); }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [menuOpen]);

  return (
    <div className="min-h-dvh">
      {/* ------------------------------ Sidebar ------------------------------ */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[16.5rem] flex-col border-r border-ink-border/60 bg-ink lg:flex">
        <div className="flex h-16 items-center border-b border-white/[0.06] px-5">
          <Link href="/dashboard" className="rounded-lg text-ink-foreground" aria-label="LeadForge — Inicio">
            <Logo markClassName="h-8 w-8" subtitle="Field intelligence" />
          </Link>
        </div>

        <div className="px-4 py-4">
          <WorkspaceSwitcher workspaces={workspaces} activeId={activeWorkspaceId} />
        </div>

        <nav aria-label="Navegación principal" className="flex-1 overflow-y-auto px-3 pb-4">
          <p className="px-2 pb-2 text-2xs font-semibold uppercase tracking-[0.16em] text-ink-muted/60">
            Espacio de trabajo
          </p>
          <ul className="space-y-0.5">
            {nav.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`group flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-fast ${
                      active
                        ? "bg-white/[0.09] text-ink-foreground"
                        : "text-ink-muted hover:bg-white/[0.05] hover:text-ink-foreground"
                    }`}
                  >
                    <item.icon
                      className={`h-[1.05rem] w-[1.05rem] shrink-0 ${active ? "text-accent" : "text-ink-muted/70 group-hover:text-ink-foreground"}`}
                      strokeWidth={1.6}
                    />
                    <span className="truncate">{item.label}</span>
                    {active ? <span className="ml-auto h-1.5 w-1.5 rounded-full bg-accent" /> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-white/[0.06] p-4">
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.035] p-3.5">
            <p className="flex items-center gap-2 text-2xs font-semibold uppercase tracking-[0.1em] text-accent">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-50" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
              </span>
              Sistema operativo
            </p>
            <p className="mt-2 text-xs leading-5 text-ink-muted/80">
              Fuentes gratuitas activas. Control de cuota habilitado.
            </p>
          </div>
          <div className="mt-3 flex gap-4 px-1 text-2xs text-ink-muted/60">
            <Link href="/legal/privacy" className="hover:text-ink-foreground">Privacidad</Link>
            <Link href="/legal/terms" className="hover:text-ink-foreground">Términos</Link>
          </div>
        </div>
      </aside>

      {/* --------------------------- Contenido --------------------------- */}
      <div className="lg:pl-[16.5rem]">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-background/85 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/dashboard" className="lg:hidden" aria-label="LeadForge — Inicio">
              <LogoMark className="h-8 w-8" />
            </Link>
            <div className="min-w-0">
              <p className="truncate font-display text-[0.9375rem] tracking-[-0.015em]">{current.label}</p>
              <p className="truncate text-2xs text-muted-foreground">{current.hint}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link href="/campaigns" className="btn-primary hidden sm:inline-flex">
              <Plus className="h-4 w-4" strokeWidth={2} />
              Nueva búsqueda
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Abrir menú"
              aria-expanded={menuOpen}
              className="btn-ghost h-10 w-10 px-0 lg:hidden"
            >
              <Menu className="h-5 w-5" strokeWidth={1.6} />
            </button>
          </div>
        </header>

        <main id="main-content" className="mx-auto max-w-[92rem] px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-10">
          {children}
        </main>
      </div>

      {/* ------------------------- Menú móvil ------------------------- */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-ink text-ink-foreground lg:hidden">
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/[0.06] px-4">
            <Logo markClassName="h-8 w-8" />
            <button type="button" onClick={closeMenu} aria-label="Cerrar menú" className="btn-ghost h-10 w-10 px-0 text-ink-muted hover:bg-white/10 hover:text-ink-foreground">
              <X className="h-5 w-5" strokeWidth={1.6} />
            </button>
          </div>
          <div className="px-4 py-4">
            <WorkspaceSwitcher workspaces={workspaces} activeId={activeWorkspaceId} />
          </div>
          <nav aria-label="Navegación" className="flex-1 overflow-y-auto px-3 pb-10">
            <ul className="space-y-1">
              {nav.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={closeMenu}
                      className={`flex min-h-12 items-center gap-3.5 rounded-xl px-3 ${
                        active ? "bg-white/[0.09]" : "hover:bg-white/[0.05]"
                      }`}
                    >
                      <item.icon className={`h-5 w-5 ${active ? "text-accent" : "text-ink-muted"}`} strokeWidth={1.6} />
                      <span>
                        <span className="block text-sm font-medium">{item.label}</span>
                        <span className="block text-2xs text-ink-muted/70">{item.hint}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      )}

      {/* --------------------- Navegación inferior móvil --------------------- */}
      <nav
        aria-label="Navegación móvil"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-ink-border/60 bg-ink/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
      >
        {NAV.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-14 flex-col items-center justify-center gap-1 text-2xs font-medium ${
                active ? "text-accent" : "text-ink-muted"
              }`}
            >
              <item.icon className="h-[1.15rem] w-[1.15rem] shrink-0" strokeWidth={1.6} />
              <span className="max-w-full truncate">{item.mobileLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
