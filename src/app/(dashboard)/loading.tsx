import { TableSkeleton } from "@/components/operational-state";

export default function DashboardLoading() {
  return (
    <div className="space-y-5" role="status" aria-label="Cargando workspace">
      <header className="border-b border-border pb-5">
        <div className="skeleton h-3 w-40" />
        <div className="skeleton mt-3 h-9 w-full max-w-xl" />
        <div className="skeleton mt-3 h-4 w-full max-w-2xl" />
      </header>
      <div className="data-panel grid grid-cols-2 gap-0 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => <div key={index} className="border-b border-r border-border p-4"><div className="skeleton h-2.5 w-24" /><div className="skeleton mt-3 h-7 w-16" /></div>)}
      </div>
      <TableSkeleton rows={7} columns={5} />
      <span className="sr-only">Cargando datos operativos.</span>
    </div>
  );
}
