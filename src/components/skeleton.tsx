export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse bg-slate-200 rounded ${className}`} />;
}

export function TableSkeleton() {
  return (
    <div className="rounded-2xl border bg-white overflow-hidden">
      <div className="p-4 border-b bg-slate-50">
        <Skeleton className="h-4 w-32" />
      </div>
      <div className="divide-y">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="p-4 flex gap-4">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function CardSkeleton() {
  return (
    <div className="bg-white rounded-2xl border p-5">
      <Skeleton className="h-3 w-20 mb-3" />
      <Skeleton className="h-6 w-16" />
    </div>
  );
}