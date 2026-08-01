"use client";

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
}: {
  children: React.ReactNode;
  isAdmin?: boolean;
  isOwner?: boolean;
}) {
  const pathname = usePathname();
  let desktopNav = NAV;
  if (isOwner) {
    desktopNav = [...desktopNav, { href: "/stats", label: "Estadísticas", mobileLabel: "Stats", hint: "Solo tú — meta 2K/día", icon: TrendingUp }];
  }
  if (isAdmin) {
    desktopNav = [...desktopNav, { href: "/admin", label: "Admin", mobileLabel: "Admin", hint: "Usuarios y salud", icon: ShieldCheck }];
  }
  const current = desktopNav.find((item) => isActive(pathname, item.href)) ?? NAV[0];

  return (
    <div className="min-h-dvh bg-background">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-72 border-r border-border bg-[#17231c] text-white lg:flex lg:flex-col">
        <div className="px-7 pb-8 pt-7">
          <Link href="/dashboard" className="inline-flex items-center gap-3" aria-label="LeadForge — Inicio">
            <span className="grid h-10 w-10 place-items-center rounded-[0.8rem] bg-[#dce9c9] font-display text-sm font-bold tracking-[-0.04em] text-[#17231c]">LF</span>
            <span>
              <span className="block font-display text-lg font-semibold tracking-[-0.04em]">LeadForge</span>
              <span className="block text-[11px] tracking-[0.12em] text-white/[0.45]">FIELD INTELLIGENCE</span>
            </span>
          </Link>
        </div>

        <nav aria-label="Navegación principal" className="flex-1 px-4">
          <p className="px-3 pb-3 text-[11px] font-semibold tracking-[0.16em] text-white/[0.35]">ESPACIO DE TRABAJO</p>
          <div className="space-y-1.5">
            {desktopNav.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`group flex min-h-14 items-center gap-3 rounded-[0.85rem] px-3.5 transition duration-200 active:scale-[0.99] ${
                    active
                      ? "bg-white text-[#17231c] shadow-[0_18px_45px_-30px_rgba(0,0,0,0.8)]"
                      : "text-white/[0.66] hover:bg-white/[0.07] hover:text-white"
                  }`}
                >
                  <item.icon className={`h-[1.1rem] w-[1.1rem] ${active ? "text-primary" : "text-white/[0.45] group-hover:text-white/80"}`} strokeWidth={1.8} />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{item.label}</span>
                    <span className={`block truncate text-[11px] ${active ? "text-foreground/50" : "text-white/[0.35]"}`}>{item.hint}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>

        <div className="m-4 rounded-[1rem] border border-white/10 bg-white/[0.055] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#dce9c9]">
            <span className="h-2 w-2 rounded-full bg-[#9fc47a] shadow-[0_0_0_4px_rgba(159,196,122,0.12)]" /> Sistema operativo
          </div>
          <p className="mt-2 text-xs leading-5 text-white/[0.45]">Fuentes gratuitas activas y control de cuota habilitado.</p>
          <div className="mt-4 flex gap-3 text-[11px] text-white/40">
            <Link href="/legal/privacy" className="hover:text-white">Privacidad</Link>
            <Link href="/legal/terms" className="hover:text-white">Términos</Link>
          </div>
        </div>
      </aside>

      <div className="lg:pl-72">
        <header className="sticky top-0 z-30 border-b border-border/80 bg-background/90 backdrop-blur-xl">
          <div className="mx-auto flex min-h-[4.5rem] max-w-[94rem] items-center justify-between gap-4 px-5 sm:px-8 lg:px-10">
            <div className="flex min-w-0 items-center gap-3">
              <Link href="/dashboard" className="grid h-9 w-9 shrink-0 place-items-center rounded-[0.7rem] bg-foreground font-display text-xs font-bold text-white lg:hidden">LF</Link>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold tracking-[0.12em] text-muted-foreground">LEADFORGE / {current.label.toUpperCase()}</p>
                <p className="truncate text-sm font-medium text-foreground/[0.72]">{current.hint}</p>
              </div>
            </div>
            <Link href="/campaigns" className="inline-flex min-h-10 items-center gap-2 rounded-[0.7rem] bg-foreground px-3.5 text-sm font-semibold text-white hover:-translate-y-0.5 hover:bg-primary active:translate-y-0">
              Nueva búsqueda <ArrowUpRight className="h-4 w-4" strokeWidth={1.8} />
            </Link>
          </div>
        </header>

        <main id="main-content" className="mx-auto max-w-[94rem] px-5 pb-28 pt-7 sm:px-8 lg:px-10 lg:pb-14 lg:pt-10">
          {children}
        </main>
      </div>

      <nav aria-label="Navegación móvil" className="fixed inset-x-3 bottom-3 z-50 grid grid-cols-5 rounded-[1.15rem] border border-white/10 bg-[#17231c]/95 p-1.5 text-white shadow-[0_24px_60px_-20px_rgba(23,35,28,0.7)] backdrop-blur-xl lg:hidden">
        {NAV.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={`flex min-h-[3.25rem] flex-col items-center justify-center gap-1 rounded-[0.8rem] px-1 text-[10px] font-medium ${active ? "bg-white text-[#17231c]" : "text-white/[0.55]"}`}>
              <item.icon className="h-4 w-4" strokeWidth={1.8} />
              <span className="max-w-full truncate">{item.mobileLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
