import { TableSkeleton } from "@/components/skeleton";

export default function ProductsLoading() {
  return (
    <div className="space-y-6">
      <div className="h-8 w-48 bg-slate-200 rounded animate-pulse" />
      <TableSkeleton />
    </div>
  );
}