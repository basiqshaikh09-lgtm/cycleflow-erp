import { TableSkeleton } from "@/components/skeleton";

export default function InventoryLoading() {
  return (
    <div className="space-y-3">
      <div className="h-5 w-40 bg-muted rounded animate-pulse" />
      <TableSkeleton />
    </div>
  );
}