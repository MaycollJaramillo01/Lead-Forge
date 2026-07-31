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
    <main id="main-content" className="grid min-h-dvh bg-background lg:grid-cols-[1.08fr_0.92fr]">
      <section className="relative hidden overflow-hidden bg-[#17231c] px-12 py-10 text-white lg:flex lg:flex-col lg:justify-between xl:px-16 xl:py-14">
        <div className="absolute inset-0 opacity-[0.07] [background-image:linear-gradient(rgba(255,255,255,.7)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.7)_1px,transparent_1px)] [background-size:54px_54px]" />
        <div className="relative inline-flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-[0.8rem] bg-[#dce9c9] font-display text-sm font-bold text-[#17231c]">LF</span><div><p className="font-display text-xl font-semibold tracking-[-0.04em]">LeadForge</p><p className="text-[10px] tracking-[0.15em] text-white/40">FIELD INTELLIGENCE</p></div></div>

        <div className="relative max-w-2xl pb-8">
          <p className="text-xs font-semibold tracking-[0.14em] text-[#b8d49d]">INTELIGENCIA DE CAMPO</p>
          <h1 className="mt-5 font-display text-5xl font-semibold leading-[0.98] tracking-[-0.06em] xl:text-6xl">Mercados locales convertidos en decisiones claras.</h1>
          <p className="mt-7 max-w-xl text-base leading-7 text-white/[0.52]">Encuentra pequeñas empresas, identifica dolor digital y organiza cada búsqueda desde un solo espacio de trabajo.</p>
          <div className="mt-10 flex gap-8 border-t border-white/10 pt-6 text-sm">
            <div><p className="font-mono text-2xl text-[#dce9c9]">12</p><p className="mt-1 text-xs text-white/40">mercados prioritarios</p></div>
            <div><p className="font-mono text-2xl text-[#dce9c9]">3d</p><p className="mt-1 text-xs text-white/40">ritmo de búsqueda</p></div>
          </div>
        </div>
        <p className="relative text-xs text-white/30">Acceso privado · LeadForge</p>
      </section>

      <section className="flex min-h-dvh items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-md">
          <div className="mb-12 flex items-center gap-3 lg:hidden"><span className="grid h-10 w-10 place-items-center rounded-[0.75rem] bg-foreground font-display text-xs font-bold text-white">LF</span><span className="font-display text-xl font-semibold">LeadForge</span></div>
          <div className="mb-8">
            <p className="text-xs font-semibold tracking-[0.12em] text-primary">ACCESO PRIVADO</p>
            <h2 className="mt-3 font-display text-4xl font-semibold tracking-[-0.055em]">Vuelve al trabajo.</h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">Ingresa tus credenciales para abrir el centro de operaciones.</p>
          </div>

          <form action={login} className="space-y-5 rounded-[1.25rem] border border-border bg-white/[0.72] p-6 shadow-[0_30px_80px_-55px_rgba(23,35,28,0.55)] sm:p-8">
            {error && <p role="alert" className="rounded-[0.7rem] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">Las credenciales no coinciden. Revisa los datos e inténtalo de nuevo.</p>}
            <label className="block"><span className="mb-2 block text-sm font-semibold">Usuario</span><span className="relative block"><UserRound className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input name="email" type="text" autoComplete="username" placeholder="tu usuario" required className="h-12 w-full rounded-[0.75rem] border border-border bg-background/[0.55] pl-11 pr-4 text-base focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10" /></span></label>
            <label className="block"><span className="mb-2 block text-sm font-semibold">Contraseña</span><span className="relative block"><LockKeyhole className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input name="password" type="password" autoComplete="current-password" placeholder="Tu contraseña" required className="h-12 w-full rounded-[0.75rem] border border-border bg-background/[0.55] pl-11 pr-4 text-base focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10" /></span></label>
            <button type="submit" className="flex h-12 w-full items-center justify-center gap-2 rounded-[0.75rem] bg-foreground px-4 text-sm font-semibold text-white hover:-translate-y-0.5 hover:bg-primary active:translate-y-0">Entrar al panel <ArrowRight className="h-4 w-4" /></button>
          </form>
          <div className="mt-6 flex justify-center gap-4 text-xs text-muted-foreground"><a href="/legal/privacy" className="hover:text-foreground">Privacidad</a><a href="/legal/terms" className="hover:text-foreground">Términos</a></div>
        </div>
      </section>
    </main>
  );
}
