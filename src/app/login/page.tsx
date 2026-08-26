import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { ArrowRight, LockKeyhole, ShieldCheck, UserRound } from "lucide-react";
import { auth, signIn } from "@/auth";
import { Logo } from "@/components/logo";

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
    <div className="grid min-h-dvh bg-background lg:grid-cols-[minmax(0,1.05fr)_minmax(420px,0.95fr)]">
      <section className="hidden border-r border-border px-12 py-12 lg:flex lg:flex-col lg:justify-between xl:px-16">
        <Logo markClassName="h-10 w-10" subtitle="Prospecting intelligence" />
        <div className="max-w-xl border-l-2 border-primary pl-6">
          <p className="eyebrow">Operating environment</p>
          <h1 className="mt-5 font-display text-[2.75rem] leading-[1.06] tracking-[-0.035em] xl:text-[3.25rem]">Convierte señales dispersas en decisiones de prospección.</h1>
          <p className="mt-6 max-w-lg text-[0.9375rem] leading-7 text-text-secondary">Descubre negocios, evalúa su contexto digital y prepara el siguiente movimiento desde un solo entorno operativo.</p>
          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-5 font-mono text-[10px] uppercase tracking-[0.12em] text-text-tertiary"><span>Discover</span><span>Qualify</span><span>Act</span></div>
        </div>
        <p className="text-2xs text-text-tertiary">Acceso privado · Lead Forge &copy; 2026</p>
      </section>

      <section className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-sm animate-reveal-up">
          <div className="mb-10 lg:hidden"><Logo markClassName="h-9 w-9" subtitle="Prospecting intelligence" /></div>

          <span className="badge-primary">
            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.8} />
            Acceso privado
          </span>
          <h2 className="mt-4 font-display text-[1.875rem] tracking-[-0.03em]">Abre tu workspace.</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Ingresa tus credenciales para continuar donde dejaste la operación.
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
              Entrar al workspace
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
