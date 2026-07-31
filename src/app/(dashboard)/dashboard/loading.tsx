import { CardSkeleton, TableSkeleton } from "@/components/skeleton";

export default function DashboardLoading() {
  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <div className="h-5 w-40 bg-muted rounded animate-pulse" />
        <div className="h-3 w-56 bg-muted rounded animate-pulse" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {Array.from({ length: 8 }).map((_, i) => <CardSkeleton key={i} />)}
      </div>
      <TableSkeleton />
    </div>
  );
}