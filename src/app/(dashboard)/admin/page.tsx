import { redirect } from "next/navigation";
import { Activity, Database, ShieldCheck, Users } from "lucide-react";
import { getSql } from "@/lib/db";
import { requireApprovedSession } from "@/lib/security/session";
import { UserActions } from "./admin-actions";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const session = await requireApprovedSession();
  if (!session) redirect("/login");
  if (session.user?.role !== "admin") redirect("/dashboard");

  const sql = getSql();
  const selfId = session.user?.id;

  let dbOk = true;
  try {
    await sql`SELECT 1`;
  } catch {
    dbOk = false;
  }

  const [users, logins, usage] = await Promise.all([
    sql`SELECT id::text AS id, email, name, role, approved, created_at
        FROM users ORDER BY approved ASC, created_at DESC LIMIT 200` as Promise<Array<Record<string, any>>>,
    sql`SELECT email, ip_address, status, requested_at
        FROM login_requests ORDER BY requested_at DESC LIMIT 15` as Promise<Array<Record<string, any>>>,
    sql`SELECT provider, COUNT(*)::int AS calls
        FROM api_usage_logs WHERE created_at >= NOW() - INTERVAL '24 hours'
        GROUP BY provider ORDER BY calls DESC` as Promise<Array<Record<string, any>>>,
  ]);

  const pending = users.filter((u) => u.approved !== true);
  const active = users.filter((u) => u.approved === true);

  return (
    <div className="space-y-5">
      <header className="border-b border-border pb-5">
        <p className="eyebrow">Administración</p>
        <h1 className="page-title mt-2">Panel de control</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Aprueba usuarios, gestiona permisos y vigila la salud del sistema.</p>
      </header>

      <section className="data-panel grid gap-0 sm:grid-cols-4">
        <Stat icon={Users} label="Usuarios activos" value={active.length} />
        <Stat icon={ShieldCheck} label="Pendientes de aprobar" value={pending.length} danger={pending.length > 0} />
        <Stat icon={Database} label="Base de datos" value={dbOk ? "OK" : "Error"} danger={!dbOk} />
        <Stat icon={Activity} label="Llamadas API (24h)" value={usage.reduce((s, r) => s + Number(r.calls ?? 0), 0)} />
      </section>

      {pending.length > 0 && (
        <Panel title="Pendientes de aprobación" subtitle="Nuevos usuarios que esperan acceso">
          <UserTable users={pending} selfId={selfId} />
        </Panel>
      )}

      <Panel title="Usuarios" subtitle="Aprobación y permisos">
        <UserTable users={active} selfId={selfId} />
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Últimos accesos" subtitle="Auditoría de intentos de login">
          <div className="divide-y divide-border text-sm">
            {logins.length === 0 && <p className="py-4 text-muted-foreground">Sin registros.</p>}
            {logins.map((l, i) => (
              <div key={i} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0 truncate">{l.email}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{l.ip_address ?? "—"}</span>
                <span className={`shrink-0 ${l.status === "ok" ? "badge-success" : l.status === "blocked" ? "badge-danger" : "badge-warning"}`}>{String(l.status)}</span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Uso de proveedores (24h)" subtitle="Control de cuota y costos">
          <div className="divide-y divide-border text-sm">
            {usage.length === 0 && <p className="py-4 text-muted-foreground">Sin actividad en 24h.</p>}
            {usage.map((u, i) => (
              <div key={i} className="flex items-center justify-between py-2.5">
                <span className="font-medium">{u.provider}</span>
                <span className="font-mono text-muted-foreground">{Number(u.calls)}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function UserTable({ users, selfId }: { users: Array<Record<string, any>>; selfId?: string }) {
  if (users.length === 0) return <p className="py-2 text-sm text-muted-foreground">No hay usuarios.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[36rem] text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs font-semibold text-muted-foreground">
            <th className="py-2 pr-3">Usuario</th>
            <th className="py-2 pr-3">Rol</th>
            <th className="py-2 pr-3">Estado</th>
            <th className="py-2 text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={String(u.id)} className="border-b border-border/60">
              <td className="py-3 pr-3"><div className="font-medium">{u.name || u.email}</div><div className="text-xs text-muted-foreground">{u.email}</div></td>
              <td className="py-3 pr-3">{u.role === "admin" ? <span className="badge bg-foreground text-background">admin</span> : <span className="text-muted-foreground">user</span>}</td>
              <td className="py-3 pr-3">{u.approved ? <span className="text-success">Aprobado</span> : <span className="text-warning-foreground">Pendiente</span>}</td>
              <td className="py-3 text-right"><UserActions userId={String(u.id)} approved={u.approved === true} role={String(u.role)} isSelf={String(u.id) === selfId} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Panel({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <section className="data-panel p-5 sm:p-6">
      <div className="mb-4"><h2 className="section-title">{title}</h2><p className="text-xs text-muted-foreground">{subtitle}</p></div>
      {children}
    </section>
  );
}

function Stat({ icon: Icon, label, value, danger = false }: { icon: typeof Users; label: string; value: string | number; danger?: boolean }) {
  return (
    <article className="flex items-center justify-between gap-3 border-b border-border p-4 last:border-b-0 sm:border-b-0 sm:border-r">
      <div>
        <p className="eyebrow-muted">{label}</p>
        <p className={`metric mt-2 ${danger ? "text-danger" : ""}`}>{value}</p>
      </div>
      <span className={`shrink-0 ${danger ? "text-danger" : "text-primary"}`}>
        <Icon className="h-4 w-4" strokeWidth={1.8} />
      </span>
    </article>
  );
}
