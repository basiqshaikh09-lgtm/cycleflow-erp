import { CardSkeleton, TableSkeleton } from "@/components/skeleton";

export default function DashboardLoading() {
  return (
    <div className="space-y-6 md:space-y-8">
      <div className="space-y-2">
        <div className="h-7 md:h-8 w-40 md:w-48 bg-slate-200 rounded animate-pulse" />
        <div className="h-4 w-56 md:w-64 bg-slate-200 rounded animate-pulse" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <CardSkeleton key={i} />
        ))}
      </div>
      <TableSkeleton />
    </div>
  );
}