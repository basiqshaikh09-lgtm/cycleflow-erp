import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";

const STATUS_COLORS: Record<string, string> = {
  received: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  diagnosed: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
  in_progress: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300",
  waiting_for_parts: "bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300",
  ready_for_delivery: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300",
  delivered: "bg-green-200 text-green-800 dark:bg-green-800 dark:text-green-200",
  cancelled: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",
};

export default async function RepairsPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: repairs } = await supabase
    .from("repair_tickets")
    .select("*, customers(name), employees(name)")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-foreground">Repairs</h1>
          <p className="text-muted-foreground text-xs">Track repair jobs from intake to delivery</p>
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
    </div>
  );
}