import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";

const STATUS_COLORS: Record<string, string> = {
  received: "bg-slate-100 text-slate-700",
  diagnosed: "bg-blue-100 text-blue-700",
  in_progress: "bg-yellow-100 text-yellow-700",
  waiting_for_parts: "bg-orange-100 text-orange-700",
  ready_for_delivery: "bg-green-100 text-green-700",
  delivered: "bg-green-200 text-green-800",
  cancelled: "bg-red-100 text-red-700",
};

export default async function RepairsPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: repairs } = await supabase
    .from("repair_tickets")
    .select("*, customers(name), employees(name)")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Repairs</h1>
          <p className="text-slate-500 text-sm md:text-base">
            Track repair jobs from intake to delivery.
          </p>
        </div>

        <Link
          href="/repairs/add"
          className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium text-center"
        >
          + New Repair Ticket
        </Link>
      </div>

      <div className="rounded-2xl border bg-white">
        {!repairs || repairs.length === 0 ? (
          <p className="text-slate-600 p-8">
            No repair tickets yet. Click "New Repair Ticket" to create one.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left">
                <tr>
                  <th className="p-4 whitespace-nowrap">Customer</th>
                  <th className="p-4 whitespace-nowrap">Problem</th>
                  <th className="p-4 whitespace-nowrap">Mechanic</th>
                  <th className="p-4 whitespace-nowrap">Status</th>
                  <th className="p-4 whitespace-nowrap">Est. Cost</th>
                  <th className="p-4"></th>
                </tr>
              </thead>
              <tbody>
                {repairs.map((r: any) => (
                  <tr key={r.id} className="border-t">
                    <td className="p-4 font-medium whitespace-nowrap">
                      {r.customers?.name}
                    </td>
                    <td className="p-4 whitespace-nowrap">{r.problem}</td>
                    <td className="p-4 whitespace-nowrap">
                      {r.employees?.name ?? "Unassigned"}
                    </td>
                    <td className="p-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-1 rounded-full text-xs font-medium capitalize ${
                          STATUS_COLORS[r.status] ?? "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {r.status.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="p-4 whitespace-nowrap">₹{r.estimated_cost ?? "—"}</td>
                    <td className="p-4">
                      <Link
                        href={`/repairs/${r.id}`}
                        className="text-blue-600 text-sm font-medium whitespace-nowrap"
                      >
                        View
                      </Link>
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