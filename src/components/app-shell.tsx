"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  DatabaseZap,
  LayoutDashboard,
  Map,
  Menu,
  Plus,
  ScanSearch,
  ShieldCheck,
  UsersRound,
  X,
} from "lucide-react";
import { Logo, LogoMark } from "@/components/logo";
import { CommandBar, type CommandDestination } from "@/components/command-bar";
import { WorkspaceSwitcher } from "@/components/workspace-switcher";
import type { WorkspaceRef } from "@/lib/workspaces";

type NavItem = {
  href: string;
  label: string;
  mobileLabel: string;
  hint: string;
  code: string;
  icon: typeof LayoutDashboard;
};

type NavGroup = { label: string; items: NavItem[] };

const DASHBOARD: NavItem = {
  href: "/dashboard",
  label: "Panel operativo",
  mobileLabel: "Panel",
  hint: "Prioridades, tareas y salud del workspace",
  code: "01",
  icon: LayoutDashboard,
};

const LEAD_EXPLORER: NavItem = {
  href: "/leads",
  label: "Lead Explorer",
  mobileLabel: "Leads",
  hint: "Comparar, filtrar e inspeccionar oportunidades",
  code: "02",
  icon: UsersRound,
};

const DISCOVERY: NavItem = {
  href: "/campaigns",
  label: "Descubrimiento",
  mobileLabel: "Buscar",
  hint: "Ejecutar búsquedas y revisar lotes",
  code: "03",
  icon: ScanSearch,
};

const ACTIVATION: NavItem = {
  href: "/exports",
  label: "Enriquecer y activar",
  mobileLabel: "Activar",
  hint: "Completar contactos, segmentar y exportar",
  code: "04",
  icon: DatabaseZap,
};

const MARKETS: NavItem = {
  href: "/markets",
  label: "Señales de mercado",
  mobileLabel: "Mercados",
  hint: "Contexto y rotación de mercados",
  code: "05",
  icon: Map,
};

const BASE_GROUPS: NavGroup[] = [
  { label: "Operación", items: [DASHBOARD, LEAD_EXPLORER] },
  { label: "Pipeline", items: [DISCOVERY, ACTIVATION] },
  { label: "Inteligencia", items: [MARKETS] },
];

const MOBILE_NAV = [DASHBOARD, LEAD_EXPLORER, DISCOVERY, ACTIVATION];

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

  const navGroups = useMemo(() => {
    const systemItems: NavItem[] = [];
    if (isOwner) {
      systemItems.push({ href: "/stats", label: "Analítica", mobileLabel: "Analítica", hint: "Rendimiento y salud del motor", code: "06", icon: BarChart3 });
    }
    if (isAdmin) {
      systemItems.push({ href: "/admin", label: "Administración", mobileLabel: "Admin", hint: "Acceso, roles y uso del sistema", code: "07", icon: ShieldCheck });
    }
    return systemItems.length ? [...BASE_GROUPS, { label: "Sistema", items: systemItems }] : BASE_GROUPS;
  }, [isAdmin, isOwner]);

  const nav = useMemo(() => navGroups.flatMap((group) => group.items), [navGroups]);
  const current = nav.find((item) => isActive(pathname, item.href)) ?? DASHBOARD;
  const currentGroup = navGroups.find((group) => group.items.some((item) => item.href === current.href));
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  const commands = useMemo<CommandDestination[]>(() => [
    ...navGroups.flatMap((group) => group.items.map((item) => ({
      href: item.href,
      label: item.label,
      hint: item.hint,
      group: group.label,
    }))),
    { href: "/leads#scoring", label: "Scoring de leads", hint: "Ordenar y revisar señales de oportunidad", group: "Lead Explorer", keywords: "score dolor prioridad" },
    { href: "/exports#enrichment", label: "Enriquecimiento", hint: "Completar emails y revisar bloqueadores", group: "Pipeline", keywords: "email hunter" },
    { href: "/exports#segments", label: "Segmentos", hint: "Elegir inventario listo para Smartlead", group: "Pipeline", keywords: "smartlead idioma dolor" },
    { href: "/exports#workflows", label: "Workflows de activación", hint: "Cola, ejecuciones y exportaciones", group: "Pipeline", keywords: "runs campañas csv" },
  ], [navGroups]);

  useEffect(() => { setMenuOpen(false); }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 z-drawer hidden w-[15rem] flex-col border-r border-border bg-surface lg:flex">
        <div className="flex h-[60px] items-center border-b border-border px-4">
          <Link href="/dashboard" className="rounded-md text-foreground" aria-label="Lead Forge — Panel operativo">
            <Logo markClassName="h-8 w-8" subtitle="Prospecting intelligence" />
          </Link>
        </div>

        <div className="border-b border-border px-3 py-3">
          <WorkspaceSwitcher workspaces={workspaces} activeId={activeWorkspaceId} />
        </div>

        <nav aria-label="Navegación principal" className="flex-1 overflow-y-auto px-2 py-3">
          {navGroups.map((group, groupIndex) => (
            <section key={group.label} className={groupIndex > 0 ? "mt-5" : ""} aria-labelledby={`nav-${groupIndex}`}>
              <h2 id={`nav-${groupIndex}`} className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
                {group.label}
              </h2>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const active = isActive(pathname, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        title={item.hint}
                        className={`group relative flex h-11 items-center gap-2.5 rounded-md px-2.5 text-sm ${
                          active
                            ? "bg-surface-3 font-semibold text-foreground"
                            : "text-secondary hover:bg-surface-2 hover:text-foreground"
                        }`}
                      >
                        {active && <span className="absolute inset-y-2 left-0 w-0.5 rounded-xs bg-primary" aria-hidden="true" />}
                        <item.icon className={`h-4 w-4 shrink-0 ${active ? "text-primary" : "text-muted-foreground group-hover:text-secondary"}`} strokeWidth={1.7} aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                        <span className="font-mono text-[9px] text-muted-foreground">{item.code}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </nav>

        <div className="border-t border-border px-4 py-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">Operating loop</p>
          <p className="mt-1.5 text-xs leading-5 text-secondary">Descubrir → enriquecer → calificar → actuar.</p>
          <div className="mt-3 flex gap-4 text-[10px] text-muted-foreground">
            <Link href="/legal/privacy" className="hover:text-secondary">Privacidad</Link>
            <Link href="/legal/terms" className="hover:text-secondary">Términos</Link>
          </div>
        </div>
      </aside>

      <div className="lg:pl-[15rem]">
        <header className="sticky top-0 z-sticky flex h-[60px] items-center justify-between gap-3 border-b border-border bg-background px-4 sm:px-5 lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/dashboard" className="lg:hidden" aria-label="Lead Forge — Panel operativo">
              <LogoMark className="h-8 w-8" />
            </Link>
            <div className="min-w-0">
              <p className="truncate text-[10px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">{currentGroup?.label ?? "Operación"} / {current.code}</p>
              <p className="mt-0.5 truncate text-sm font-semibold text-foreground">{current.label}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <CommandBar destinations={commands} />
            <Link href="/campaigns" className="btn-primary hidden sm:inline-flex">
              <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              Nueva búsqueda
            </Link>
            <button type="button" onClick={() => setMenuOpen(true)} aria-label="Abrir navegación" aria-expanded={menuOpen} aria-controls="mobile-navigation" className="btn-ghost h-10 w-10 px-0 lg:hidden">
              <Menu className="h-5 w-5" strokeWidth={1.7} aria-hidden="true" />
            </button>
          </div>
        </header>

        <main id="main-content" className="w-full px-4 pb-24 pt-5 sm:px-5 lg:px-6 lg:pb-10 lg:pt-6">
          {children}
        </main>
      </div>

      {menuOpen && (
        <div id="mobile-navigation" role="dialog" aria-modal="true" aria-label="Navegación de Lead Forge" className="fixed inset-0 z-modal flex flex-col bg-background lg:hidden">
          <div className="flex h-[60px] shrink-0 items-center justify-between border-b border-border px-4">
            <Logo markClassName="h-8 w-8" subtitle="Prospecting intelligence" />
            <button type="button" onClick={closeMenu} aria-label="Cerrar navegación" className="btn-ghost h-10 w-10 px-0">
              <X className="h-5 w-5" strokeWidth={1.7} aria-hidden="true" />
            </button>
          </div>
          <div className="border-b border-border px-4 py-3">
            <WorkspaceSwitcher workspaces={workspaces} activeId={activeWorkspaceId} />
          </div>
          <nav aria-label="Navegación móvil" className="flex-1 overflow-y-auto px-3 py-4">
            {navGroups.map((group, groupIndex) => (
              <section key={group.label} className={groupIndex > 0 ? "mt-6" : ""}>
                <h2 className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">{group.label}</h2>
                <ul className="space-y-1">
                  {group.items.map((item) => {
                    const active = isActive(pathname, item.href);
                    return (
                      <li key={item.href}>
                        <Link href={item.href} onClick={closeMenu} aria-current={active ? "page" : undefined} className={`flex min-h-14 items-center gap-3 rounded-md px-3 ${active ? "bg-surface-3 text-foreground" : "text-secondary hover:bg-surface-2"}`}>
                          <item.icon className={`h-5 w-5 ${active ? "text-primary" : "text-muted-foreground"}`} strokeWidth={1.7} aria-hidden="true" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{item.label}</span>
                            <span className="mt-0.5 block truncate text-xs text-muted-foreground">{item.hint}</span>
                          </span>
                          <span className="font-mono text-[10px] text-muted-foreground">{item.code}</span>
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

      <nav aria-label="Navegación móvil rápida" className="fixed inset-x-0 bottom-0 z-drawer grid grid-cols-4 border-t border-border bg-surface px-1 pb-[env(safe-area-inset-bottom)] lg:hidden">
        {MOBILE_NAV.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={`relative flex min-h-14 flex-col items-center justify-center gap-1 text-[10px] font-medium ${active ? "text-primary" : "text-muted-foreground"}`}>
              {active && <span className="absolute inset-x-5 top-0 h-0.5 bg-primary" aria-hidden="true" />}
              <item.icon className="h-[1.125rem] w-[1.125rem] shrink-0" strokeWidth={1.7} aria-hidden="true" />
              <span className="max-w-full truncate">{item.mobileLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
