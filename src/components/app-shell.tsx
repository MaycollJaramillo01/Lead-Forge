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

type NavItem = {
  href: string;
  label: string;
  mobileLabel: string;
  hint: string;
  icon: typeof LayoutDashboard;
  step?: number;
};

type NavGroup = { label: string; items: NavItem[] };

const HOME: NavItem = {
  href: "/dashboard",
  label: "Inicio",
  mobileLabel: "Inicio",
  hint: "Qué necesita atención hoy",
  icon: LayoutDashboard,
};

const WORKFLOW: NavItem[] = [
  { href: "/campaigns", label: "Descubrir negocios", mobileLabel: "Descubrir", hint: "Crea una búsqueda", icon: Search, step: 1 },
  { href: "/leads", label: "Priorizar leads", mobileLabel: "Leads", hint: "Filtra oportunidades", icon: UsersRound, step: 2 },
  { href: "/exports", label: "Activar campañas", mobileLabel: "Activar", hint: "Prepara listas y envíos", icon: Download, step: 3 },
];

const MARKETS: NavItem = {
  href: "/markets",
  label: "Mercados",
  mobileLabel: "Mercados",
  hint: "Decide dónde buscar",
  icon: Map,
};

const BASE_GROUPS: NavGroup[] = [
  { label: "Operación", items: [HOME] },
  { label: "Flujo de trabajo", items: WORKFLOW },
  { label: "Inteligencia", items: [MARKETS] },
];

const MOBILE_NAV = [HOME, ...WORKFLOW];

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
  const systemItems: NavItem[] = [];

  if (isOwner) {
    systemItems.push({ href: "/stats", label: "Estadísticas", mobileLabel: "Stats", hint: "Meta y salud operativa", icon: TrendingUp });
  }
  if (isAdmin) {
    systemItems.push({ href: "/admin", label: "Administración", mobileLabel: "Admin", hint: "Usuarios y configuración", icon: ShieldCheck });
  }

  const navGroups = systemItems.length
    ? [...BASE_GROUPS, { label: "Sistema", items: systemItems }]
    : BASE_GROUPS;
  const nav = navGroups.flatMap((group) => group.items);
  const current = nav.find((item) => isActive(pathname, item.href)) ?? HOME;
  const currentGroup = navGroups.find((group) => group.items.some((item) => item.href === current.href));
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  useEffect(() => { setMenuOpen(false); }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [menuOpen]);

  return (
    <div className="min-h-dvh">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[18rem] flex-col border-r border-ink-border/60 bg-ink lg:flex">
        <div className="flex h-[4.5rem] items-center border-b border-white/[0.06] px-5">
          <Link href="/dashboard" className="rounded-lg text-ink-foreground" aria-label="LeadForge — Inicio">
            <Logo markClassName="h-8 w-8" subtitle="Lead operations" />
          </Link>
        </div>

        <div className="px-4 py-4">
          <WorkspaceSwitcher workspaces={workspaces} activeId={activeWorkspaceId} />
        </div>

        <nav aria-label="Navegación principal" className="flex-1 overflow-y-auto px-3 pb-5">
          {navGroups.map((group, groupIndex) => (
            <section key={group.label} className={groupIndex > 0 ? "mt-5" : ""} aria-labelledby={`nav-${groupIndex}`}>
              <h2 id={`nav-${groupIndex}`} className="px-3 pb-2 text-2xs font-semibold uppercase tracking-[0.16em] text-ink-muted/55">
                {group.label}
              </h2>
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const active = isActive(pathname, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={`group relative flex min-h-12 items-center gap-3 rounded-xl px-3 py-2 transition-all duration-fast ${
                          active
                            ? "bg-white/[0.1] text-ink-foreground shadow-xs"
                            : "text-ink-muted hover:bg-white/[0.05] hover:text-ink-foreground"
                        }`}
                      >
                        {active && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-accent" aria-hidden="true" />}
                        <item.icon className={`h-[1.05rem] w-[1.05rem] shrink-0 ${active ? "text-accent" : "text-ink-muted/70 group-hover:text-ink-foreground"}`} strokeWidth={1.7} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{item.label}</span>
                          <span className="mt-0.5 block truncate text-2xs text-ink-muted/65">{item.hint}</span>
                        </span>
                        {item.step && <span className="font-mono text-2xs text-ink-muted/45">0{item.step}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </nav>

        <div className="border-t border-white/[0.06] px-4 py-4">
          <p className="px-1 text-2xs leading-5 text-ink-muted/60">Descubre → prioriza → activa. Cada lead conserva su contexto durante todo el flujo.</p>
          <div className="mt-2 flex gap-4 px-1 text-2xs text-ink-muted/55">
            <Link href="/legal/privacy" className="hover:text-ink-foreground">Privacidad</Link>
            <Link href="/legal/terms" className="hover:text-ink-foreground">Términos</Link>
          </div>
        </div>
      </aside>

      <div className="lg:pl-[18rem]">
        <header className="sticky top-0 z-30 flex h-[4.5rem] items-center justify-between gap-4 border-b border-border bg-background/88 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/dashboard" className="lg:hidden" aria-label="LeadForge — Inicio">
              <LogoMark className="h-8 w-8" />
            </Link>
            <div className="min-w-0">
              <p className="truncate text-2xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">{currentGroup?.label ?? "Operación"}</p>
              <p className="mt-0.5 truncate font-display text-[0.9375rem] tracking-[-0.015em]">{current.label}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link href="/campaigns" className="btn-primary hidden sm:inline-flex">
              <Plus className="h-4 w-4" strokeWidth={2} />
              Buscar negocios
            </Link>
            <button type="button" onClick={() => setMenuOpen(true)} aria-label="Abrir menú" aria-expanded={menuOpen} aria-controls="mobile-navigation" className="btn-ghost h-10 w-10 px-0 lg:hidden">
              <Menu className="h-5 w-5" strokeWidth={1.7} />
            </button>
          </div>
        </header>

        <main id="main-content" className="mx-auto max-w-[90rem] px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
          {children}
        </main>
      </div>

      {menuOpen && (
        <div id="mobile-navigation" className="fixed inset-0 z-50 flex flex-col bg-ink text-ink-foreground lg:hidden">
          <div className="flex h-[4.5rem] shrink-0 items-center justify-between border-b border-white/[0.06] px-4">
            <Logo markClassName="h-8 w-8" subtitle="Lead operations" />
            <button type="button" onClick={closeMenu} aria-label="Cerrar menú" className="btn-ghost h-10 w-10 px-0 text-ink-muted hover:bg-white/10 hover:text-ink-foreground">
              <X className="h-5 w-5" strokeWidth={1.7} />
            </button>
          </div>
          <div className="px-4 py-4">
            <WorkspaceSwitcher workspaces={workspaces} activeId={activeWorkspaceId} />
          </div>
          <nav aria-label="Navegación" className="flex-1 overflow-y-auto px-3 pb-10">
            {navGroups.map((group, groupIndex) => (
              <section key={group.label} className={groupIndex > 0 ? "mt-5" : ""}>
                <h2 className="px-3 pb-2 text-2xs font-semibold uppercase tracking-[0.16em] text-ink-muted/55">{group.label}</h2>
                <ul className="space-y-1">
                  {group.items.map((item) => {
                    const active = isActive(pathname, item.href);
                    return (
                      <li key={item.href}>
                        <Link href={item.href} onClick={closeMenu} aria-current={active ? "page" : undefined} className={`flex min-h-14 items-center gap-3.5 rounded-xl px-3 ${active ? "bg-white/[0.1]" : "hover:bg-white/[0.05]"}`}>
                          <item.icon className={`h-5 w-5 ${active ? "text-accent" : "text-ink-muted"}`} strokeWidth={1.7} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{item.label}</span>
                            <span className="block truncate text-2xs text-ink-muted/65">{item.hint}</span>
                          </span>
                          {item.step && <span className="font-mono text-2xs text-ink-muted/45">0{item.step}</span>}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </nav>
        </div>
      )}

      <nav aria-label="Navegación móvil" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-ink-border/60 bg-ink/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        {MOBILE_NAV.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={`relative flex min-h-14 flex-col items-center justify-center gap-1 text-2xs font-medium ${active ? "text-accent" : "text-ink-muted"}`}>
              {active && <span className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-accent" aria-hidden="true" />}
              <item.icon className="h-[1.15rem] w-[1.15rem] shrink-0" strokeWidth={1.7} />
              <span className="max-w-full truncate">{item.mobileLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
