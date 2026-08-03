import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";

const PAGE_SIZE = 20;

const STATUS_COLORS: Record<string, string> = {
  received: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  diagnosed: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
  in_progress: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300",
  waiting_for_parts: "bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300",
  ready_for_delivery: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300",
  delivered: "bg-green-200 text-green-800 dark:bg-green-800 dark:text-green-200",
  cancelled: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",
};

export default async function RepairsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Repairs")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Repairs.</p></div>;
  }

  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? "1"));
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const { data: repairs, count } = await supabase
    .from("repair_tickets")
    .select("*, customers(name), employees(name)", { count: "exact" })
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false })
    .range(from, to);

  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-foreground">Repairs</h1>
          <p className="text-muted-foreground text-xs">{count ?? 0} total repair tickets</p>
        </div>
        <Link href="/repairs/add" className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium text-center">
          + New Repair Ticket
        </Link>
      </div>

      <div className="rounded-lg border border-border bg-card">
        {!repairs || repairs.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">No repair tickets yet. Click "New Repair Ticket" to create one.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Customer</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Problem</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Mechanic</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Status</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Est. Cost</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {repairs.map((r: any) => (
                  <tr key={r.id} className="border-t border-border hover:bg-muted/50">
                    <td className="px-3 py-1.5 font-medium whitespace-nowrap text-foreground">{r.customers?.name}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{r.problem}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{r.employees?.name ?? "Unassigned"}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium capitalize ${STATUS_COLORS[r.status] ?? "bg-slate-100 text-slate-700"}`}>
                        {r.status.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">₹{r.estimated_cost ?? "—"}</td>
                    <td className="px-3 py-1.5">
                      <Link href={`/repairs/${r.id}`} className="text-brand text-xs font-medium">View</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex justify-center gap-2">
          {page > 1 && <Link href={`/repairs?page=${page - 1}`} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Previous</Link>}
          <span className="px-3 py-1.5 text-xs text-muted-foreground">Page {page} of {totalPages}</span>
          {page < totalPages && <Link href={`/repairs?page=${page + 1}`} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Next</Link>}
        </div>
      )}
    </div>
  );
}