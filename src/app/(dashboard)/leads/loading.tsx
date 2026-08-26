import { TableSkeleton } from "@/components/operational-state";

export default function LeadExplorerLoading() {
  return (
    <div className="space-y-5" role="status" aria-label="Cargando Lead Explorer">
      <header className="border-b border-border pb-5"><div className="skeleton h-3 w-52" /><div className="skeleton mt-3 h-9 w-full max-w-2xl" /><div className="skeleton mt-3 h-4 w-full max-w-xl" /></header>
      <div className="data-panel grid grid-cols-3 gap-0"><div className="skeleton m-4 h-8" /><div className="skeleton m-4 h-8" /><div className="skeleton m-4 h-8" /></div>
      <div className="skeleton h-12 w-full" />
      <TableSkeleton rows={9} columns={6} />
      <span className="sr-only">Cargando registros y filtros.</span>
    </div>
  );
}
