"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  Download,
  LayoutDashboard,
  Map,
  Search,
  ShieldCheck,
  TrendingUp,
  UsersRound,
} from "lucide-react";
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
  const [menuItems, setMenuItems] = useState<string[]>([]);
  const menuAnimating = useRef(false);

  let desktopNav = NAV;
  if (isOwner) {
    desktopNav = [...desktopNav, { href: "/stats", label: "Estadísticas", mobileLabel: "Stats", hint: "Solo tú — meta 2K/día", icon: TrendingUp }];
  }
  if (isAdmin) {
    desktopNav = [...desktopNav, { href: "/admin", label: "Admin", mobileLabel: "Admin", hint: "Usuarios y salud", icon: ShieldCheck }];
  }
  const current = desktopNav.find((item) => isActive(pathname, item.href)) ?? NAV[0];

  const openMenu = useCallback(() => {
    setMenuOpen(true);
    const hrefs = desktopNav.map((item) => item.href);
    setTimeout(() => setMenuItems(hrefs), 20);
  }, [desktopNav]);

  const closeMenu = useCallback(() => {
    setMenuItems([]);
    menuAnimating.current = true;
  }, []);

  useEffect(() => {
    if (menuOpen) document.body.style.overflow = "hidden";
    else document.body.style.overflow = "";
    return () => { document.body.style.overflow = ""; };
  }, [menuOpen]);

  return (
    <div className="min-h-dvh bg-background">
      {/* Desktop sidebar — double-bezel dark */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-72 lg:flex lg:flex-col">
        <div className="m-3 mb-2 flex-1 rounded-[1.75rem] bg-gradient-to-br from-white/[0.06] via-white/[0.03] to-transparent p-[2px] shadow-[0_2px_16px_rgba(0,0,0,0.2)]">
          <div className="flex flex-col rounded-[calc(1.75rem-0.375rem)] bg-[#0e1914] px-4 py-6 shadow-[inset_0_1px_2px_rgba(255,255,255,0.04)] h-full">
            <Link href="/dashboard" className="inline-flex items-center gap-3.5 px-1" aria-label="LeadForge — Inicio">
              <span className="grid h-10 w-10 place-items-center rounded-[0.9rem] bg-[#dce9c9] font-display text-sm font-bold tracking-[-0.04em] text-[#17231c] shadow-[0_4px_16px_rgba(220,233,201,0.15)]">LF</span>
              <span>
                <span className="block font-display text-lg font-semibold tracking-[-0.04em] text-white">LeadForge</span>
                <span className="block text-[10px] font-medium tracking-[0.14em] text-white/[0.35]">FIELD INTELLIGENCE</span>
              </span>
            </Link>

            <div className="mt-6">
              <WorkspaceSwitcher workspaces={workspaces} activeId={activeWorkspaceId} />
            </div>

            <nav aria-label="Navegación principal" className="mt-6 flex-1 space-y-1">
              <p className="px-4 pb-2 text-[10px] font-semibold tracking-[0.18em] text-white/[0.25]">ESPACIO DE TRABAJO</p>
              {desktopNav.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`group flex min-h-[3.25rem] items-center gap-3.5 rounded-[1rem] px-4 transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.985] ${
                      active
                        ? "bg-white text-[#17231c] shadow-[0_12px_32px_-16px_rgba(0,0,0,0.5)]"
                        : "text-white/[0.58] hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    <item.icon className={`h-[1.05rem] w-[1.05rem] flex-shrink-0 ${active ? "text-[#2d5a42]" : "text-white/[0.38] group-hover:text-white/75"}`} strokeWidth={1.4} />
                    <span className="min-w-0">
                      <span className="block text-[0.875rem] font-semibold leading-tight">{item.label}</span>
                      <span className={`block truncate text-[10px] leading-tight mt-0.5 ${active ? "text-[#2d5a42]/45" : "text-white/[0.28]"}`}>{item.hint}</span>
                    </span>
                  </Link>
                );
              })}
            </nav>

            <div className="mt-auto rounded-[1rem] border border-white/[0.07] bg-white/[0.03] p-4">
              <div className="flex items-center gap-2.5 text-xs font-semibold text-[#dce9c9]">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#9fc47a] opacity-40" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#9fc47a] shadow-[0_0_0_5px_rgba(159,196,122,0.1)]" />
                </span>
                Sistema operativo
              </div>
              <p className="mt-2.5 text-xs leading-5 text-white/[0.38]">Fuentes gratuitas activas. Control de cuota habilitado.</p>
              <div className="mt-4 flex gap-4 text-[11px] text-white/25">
                <Link href="/legal/privacy" className="transition-colors duration-300 hover:text-white/60">Privacidad</Link>
                <Link href="/legal/terms" className="transition-colors duration-300 hover:text-white/60">Términos</Link>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="lg:pl-72">
        {/* Fluid Island Header */}
        <header className="sticky top-4 z-30 mx-3 flex min-h-[3.5rem] max-w-[94rem] items-center justify-between gap-4 rounded-[1.25rem] border border-white/[0.5] bg-background/75 px-4 py-1.5 shadow-[0_4px_24px_-8px_hsl(148,20%,9%,0.04)] backdrop-blur-3xl lg:mx-auto lg:px-5">
          <div className="flex min-w-0 items-center gap-3.5">
            <Link href="/dashboard" className="grid h-8 w-8 shrink-0 place-items-center rounded-[0.7rem] bg-foreground font-display text-[10px] font-bold text-white lg:hidden">LF</Link>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold tracking-[0.14em] text-primary/70 uppercase">LeadForge / {current.label.toUpperCase()}</p>
              <p className="truncate text-[0.8125rem] font-medium text-foreground/55">{current.hint}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link href="/campaigns" className="group hidden min-h-10 items-center gap-2.5 rounded-2xl bg-foreground px-5 py-2 text-sm font-semibold text-[#f3f4ed] transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:-translate-y-[1px] hover:shadow-2xl hover:shadow-foreground/15 active:translate-y-0 active:scale-[0.98] sm:inline-flex">
              Nueva búsqueda
              <span className="grid h-6 w-6 place-items-center rounded-full bg-white/[0.12] transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-0.5 group-hover:scale-110">
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.4} />
              </span>
            </Link>

            {/* Hamburger morph button */}
            <button
              type="button"
              onClick={() => menuOpen ? closeMenu() : openMenu()}
              aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
              aria-expanded={menuOpen}
              className={`grid h-10 w-10 place-items-center rounded-xl transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-foreground/[0.04] active:scale-95 lg:hidden ${menuOpen ? "hamburger-open" : ""}`}
            >
              <span className="flex flex-col gap-[4px]">
                <span className="hamburger-line hamburger-top" />
                <span className="hamburger-line hamburger-middle" />
                <span className="hamburger-line hamburger-bottom" />
              </span>
            </button>
          </div>

          {/* Mobile full-screen menu overlay */}
          {menuOpen && (
            <div
              ref={ref => { if (ref) { setTimeout(() => { if (menuAnimating.current) { setMenuOpen(false); menuAnimating.current = false; } }, 400); } }}
              className="fixed inset-0 z-50 flex flex-col bg-background/95 backdrop-blur-3xl lg:hidden"
            >
              <div className="flex h-20 items-center justify-between px-5 flex-shrink-0">
                <span className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-[0.75rem] bg-foreground font-display text-xs font-bold text-white">LF</span>
                  <span className="font-display text-lg font-semibold">LeadForge</span>
                </span>
                <button
                  type="button"
                  onClick={closeMenu}
                  className="grid h-10 w-10 place-items-center rounded-xl hover:bg-foreground/[0.04] transition-colors"
                  aria-label="Cerrar menú"
                >
                  <span className="h-[1.25px] w-5 bg-foreground rounded-full relative after:absolute after:inset-0 after:rotate-90 after:bg-foreground after:rounded-full -rotate-45" />
                </button>
              </div>
              <div className="px-5 pb-4" onClick={(event) => event.stopPropagation()}>
                <WorkspaceSwitcher workspaces={workspaces} activeId={activeWorkspaceId} />
              </div>
              <nav className="flex-1 overflow-y-auto px-5 pb-10 pt-2 space-y-1" onClick={closeMenu}>
                {desktopNav.map((item, index) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex min-h-[3.25rem] items-center gap-4 rounded-2xl px-5 transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-foreground/[0.04] ${menuItems.includes(item.href) ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"}`}
                    style={{ transitionDelay: `${index * 80}ms` }}
                  >
                    <item.icon className="h-5 w-5 text-white/[0.5]" strokeWidth={1.4} />
                    <div>
                      <p className="text-sm font-semibold">{item.label}</p>
                      <p className="text-xs text-foreground/40">{item.hint}</p>
                    </div>
                  </Link>
                ))}
              </nav>
            </div>
          )}
        </header>

        <main id="main-content" className="mx-auto max-w-[94rem] px-5 pb-28 pt-6 sm:px-8 lg:px-10 lg:pb-6 lg:pt-6">
          {children}
        </main>
      </div>

      {/* Mobile bottom nav — floating pill */}
      <nav aria-label="Navegación móvil" className="fixed inset-x-3 bottom-4 z-50 grid grid-cols-5 rounded-2xl border border-white/[0.12] bg-[#101a15]/95 p-1.5 text-white shadow-[0_28px_64px_-22px_rgba(12,20,16,0.75)] backdrop-blur-3xl lg:hidden">
        {NAV.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-[3.25rem] flex-col items-center justify-center gap-1 rounded-[0.9rem] px-1 text-[10px] font-medium transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.95] ${active ? "bg-white text-[#17231c]" : "text-white/[0.48] hover:text-white/80"}`}
            >
              <item.icon className="h-4 w-4 flex-shrink-0" strokeWidth={1.2} />
              <span className="max-w-full truncate">{item.mobileLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}