import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { ArrowRight, LockKeyhole, UserRound } from "lucide-react";
import { auth, signIn } from "@/auth";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const session = await auth();
  if (session?.user?.approved === true) redirect("/dashboard");
  const { error } = await searchParams;

  async function login(formData: FormData) {
    "use server";
    try {
      await signIn("credentials", {
        email: formData.get("email"),
        password: formData.get("password"),
        redirectTo: "/dashboard",
      });
    } catch (cause) {
      if (cause instanceof AuthError) redirect("/login?error=1");
      throw cause;
    }
  }

  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[1.1fr_0.9fr]">
      {/* Hero section — dark with subtle ethereal glow */}
      <section className="relative hidden overflow-hidden bg-[#0e1914] px-12 py-12 text-white lg:flex lg:flex-col lg:justify-between xl:px-16 xl:py-16">
        <div className="absolute inset-0 opacity-[0.06] [background-image:linear-gradient(rgba(255,255,255,.12)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.12)_1px,transparent_1px)] [background-size:62px_62px]" />
        <div className="absolute -top-40 -right-40 h-[600px] w-[600px] rounded-full bg-[hsl(152,40%,62%)] blur-[180px] opacity-[0.06]" />
        <div className="absolute -bottom-20 -left-20 h-[400px] w-[400px] rounded-full bg-[hsl(145,35%,55%)] blur-[140px] opacity-[0.05]" />

        <div className="relative inline-flex items-center gap-3.5">
          <span className="grid h-11 w-11 place-items-center rounded-[0.9rem] bg-[#dce9c9] font-display text-sm font-bold tracking-[-0.04em] text-[#17231c] shadow-[0_4px_20px_rgba(220,233,201,0.12)]">LF</span>
          <div>
            <p className="font-display text-xl font-semibold tracking-[-0.04em]">LeadForge</p>
            <p className="text-[10px] font-medium tracking-[0.16em] text-white/[0.32]">FIELD INTELLIGENCE</p>
          </div>
        </div>

        <div className="relative max-w-xl pb-8">
          <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.04] px-4 py-1.5 text-[10px] font-semibold tracking-[0.16em] text-[#b8d49d] uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-[#9fc47a] animate-pulse" />
            Inteligencia de campo
          </div>
          <h1 className="font-display text-5xl font-semibold leading-[0.96] tracking-[-0.06em] xl:text-6xl">
            Mercados locales convertidos en decisiones claras.
          </h1>
          <p className="mt-8 max-w-lg text-base leading-7 text-white/[0.42]">
            Encuentra pequeñas empresas, identifica dolor digital y organiza cada búsqueda desde un solo espacio de trabajo.
          </p>
          <div className="mt-12 flex gap-10 border-t border-white/[0.06] pt-7">
            <div>
              <p className="font-mono text-2xl font-medium tabular-nums text-[#dce9c9]">12</p>
              <p className="mt-1.5 text-xs text-white/[0.32]">mercados prioritarios</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-medium tabular-nums text-[#dce9c9]">3d</p>
              <p className="mt-1.5 text-xs text-white/[0.32]">ritmo de búsqueda</p>
            </div>
          </div>
        </div>

        <p className="relative text-[11px] text-white/[0.18]">Acceso privado · LeadForge &copy; 2026</p>
      </section>

      {/* Login form side */}
      <section className="flex items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-md animate-reveal-up">
          <div className="mb-12 flex items-center gap-3 lg:hidden">
            <span className="grid h-10 w-10 place-items-center rounded-[0.75rem] bg-foreground font-display text-xs font-bold text-white">LF</span>
            <span className="font-display text-xl font-semibold">LeadForge</span>
          </div>

          <div className="mb-8">
            <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-primary/[0.12] bg-primary/[0.04] px-3.5 py-1.5 text-[10px] font-semibold tracking-[0.14em] text-primary">
              <span className="h-1.5 w-1.5 rounded-full bg-primary/60" />
              ACCESO PRIVADO
            </div>
            <h2 className="font-display text-4xl font-semibold tracking-[-0.055em]">Vuelve al trabajo.</h2>
            <p className="mt-4 text-sm leading-6 text-foreground/45">Ingresa tus credenciales para abrir el centro de operaciones.</p>
          </div>

          {/* Double-bezel form card */}
          <div className="rounded-[1.75rem] bg-gradient-to-br from-primary/[0.06] via-primary/[0.02] to-transparent p-[2px] shadow-[0_12px_48px_-16px_hsl(148,42%,16%,0.12)]">
            <form action={login} className="space-y-5 rounded-[calc(1.75rem-0.375rem)] bg-background p-8 shadow-[inset_0_1px_2px_rgba(255,255,255,0.6)]">
              {error && (
                <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 animate-reveal-scale">
                  Las credenciales no coinciden. Revisa los datos e inténtalo de nuevo.
                </p>
              )}

              <label className="block">
                <span className="mb-2 block text-sm font-semibold text-foreground/75">Usuario</span>
                <span className="relative block">
                  <UserRound className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/25" strokeWidth={1.4} />
                  <input
                    name="email"
                    type="text"
                    autoComplete="username"
                    placeholder="tu usuario"
                    required
                    className="h-12 w-full rounded-xl border border-border/60 pl-11 pr-4 text-sm text-foreground placeholder:text-foreground/20 bg-white/[0.65] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] focus:border-primary/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/10"
                  />
                </span>
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-semibold text-foreground/75">Contraseña</span>
                <span className="relative block">
                  <LockKeyhole className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/25" strokeWidth={1.4} />
                  <input
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Tu contraseña"
                    required
                    className="h-12 w-full rounded-xl border border-border/60 bg-white/[0.65] pl-11 pr-4 text-foreground placeholder:text-foreground/20 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] focus:border-primary/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/10"
                  />
                </span>
              </label>

              <button
                type="submit"
                className="group flex h-12 w-full items-center justify-center gap-2.5 rounded-2xl bg-foreground px-5 text-sm font-semibold text-[#f3f4ed] transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] hover:-translate-y-[2px] hover:shadow-2xl hover:shadow-foreground/20 active:translate-y-0 active:scale-[0.98]"
              >
                Entrar al panel
                <span className="grid h-6 w-6 place-items-center rounded-full bg-white/[0.12] transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-1 group-hover:scale-110">
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.4} />
                </span>
              </button>
            </form>
          </div>

          <div className="mt-8 flex justify-center gap-6 text-xs text-foreground/30">
            <a href="/legal/privacy" className="transition-colors duration-300 hover:text-foreground/60">Privacidad</a>
            <a href="/legal/terms" className="transition-colors duration-300 hover:text-foreground/60">Términos</a>
          </div>
        </div>
      </section>
    </div>
  );
}