import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { ArrowRight, LockKeyhole, ShieldCheck, UserRound } from "lucide-react";
import { auth, signIn } from "@/auth";
import { Logo, LogoMark } from "@/components/logo";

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
    <div className="grid min-h-dvh lg:grid-cols-2">
      {/* Panel de marca */}
      <section className="relative hidden overflow-hidden bg-ink px-12 py-14 text-ink-foreground lg:flex lg:flex-col lg:justify-between xl:px-16">
        <div className="pointer-events-none absolute inset-0 opacity-[0.045] [background-image:linear-gradient(rgba(255,255,255,.6)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.6)_1px,transparent_1px)] [background-size:56px_56px]" />
        <div className="pointer-events-none absolute -right-32 -top-32 h-[34rem] w-[34rem] rounded-full bg-primary opacity-[0.14] blur-[140px]" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-[26rem] w-[26rem] rounded-full bg-accent opacity-[0.10] blur-[130px]" />

        <Logo className="relative" markClassName="h-10 w-10" subtitle="Field intelligence" />

        <div className="relative max-w-xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1 text-2xs font-semibold uppercase tracking-[0.14em] text-accent">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            Inteligencia de campo
          </span>
          <h1 className="mt-7 font-display text-[2.75rem] leading-[1.06] tracking-[-0.035em] xl:text-[3.25rem]">
            Mercados locales convertidos en decisiones claras.
          </h1>
          <p className="mt-6 max-w-lg text-[0.9375rem] leading-7 text-ink-muted">
            Encuentra pequeñas empresas, identifica dolor digital y organiza cada búsqueda desde un solo espacio de trabajo.
          </p>
          <dl className="mt-10 grid max-w-md grid-cols-2 gap-6 border-t border-white/10 pt-7">
            <div>
              <dt className="text-2xs uppercase tracking-[0.1em] text-ink-muted/70">Mercados prioritarios</dt>
              <dd className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-accent">12</dd>
            </div>
            <div>
              <dt className="text-2xs uppercase tracking-[0.1em] text-ink-muted/70">Ritmo de búsqueda</dt>
              <dd className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-accent">3d</dd>
            </div>
          </dl>
        </div>

        <p className="relative text-2xs text-ink-muted/50">Acceso privado · LeadForge &copy; 2026</p>
      </section>

      {/* Formulario */}
      <section className="flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-sm animate-reveal-up">
          <div className="mb-10 lg:hidden">
            <LogoMark className="h-10 w-10" />
          </div>

          <span className="badge-primary">
            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.8} />
            Acceso privado
          </span>
          <h2 className="mt-4 font-display text-[1.875rem] tracking-[-0.03em]">Vuelve al trabajo.</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Ingresa tus credenciales para abrir el centro de operaciones.
          </p>

          <form action={login} className="mt-8 space-y-4">
            {error && (
              <p role="alert" className="alert-danger animate-reveal-scale">
                Las credenciales no coinciden. Revisa los datos e inténtalo de nuevo.
              </p>
            )}

            <label className="block">
              <span className="label">Usuario</span>
              <span className="relative block">
                <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.6} />
                <input
                  name="email"
                  type="text"
                  autoComplete="username"
                  placeholder="tu usuario"
                  required
                  className="input h-11 pl-10"
                />
              </span>
            </label>

            <label className="block">
              <span className="label">Contraseña</span>
              <span className="relative block">
                <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.6} />
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Tu contraseña"
                  required
                  className="input h-11 pl-10"
                />
              </span>
            </label>

            <button type="submit" className="btn-primary group h-11 w-full">
              Entrar al panel
              <ArrowRight className="h-4 w-4 transition-transform duration-medium ease-out-expo group-hover:translate-x-0.5" strokeWidth={1.8} />
            </button>
          </form>

          <div className="mt-8 flex justify-center gap-5 text-2xs text-muted-foreground">
            <a href="/legal/privacy" className="hover:text-foreground">Privacidad</a>
            <a href="/legal/terms" className="hover:text-foreground">Términos</a>
          </div>
        </div>
      </section>
    </div>
  );
}
