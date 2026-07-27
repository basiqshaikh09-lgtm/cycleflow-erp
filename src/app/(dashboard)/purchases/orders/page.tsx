import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  sent: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
  received: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300",
  cancelled: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",
};

export default async function PurchaseOrdersPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: orders } = await supabase
    .from("purchase_orders")
    .select("*, suppliers(name)")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-foreground">Purchase Orders</h1>
          <p className="text-muted-foreground text-xs">Raise POs before receiving stock and billing</p>
        </div>
        <Link href="/purchases/orders/add" className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium text-center">
          + New Purchase Order
        </Link>
      </div>

      <div className="rounded-lg border border-border bg-card">
        {!orders || orders.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">No purchase orders yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="px-3 py-2 text-foreground font-medium">PO #</th>
                  <th className="px-3 py-2 text-foreground font-medium">Supplier</th>
                  <th className="px-3 py-2 text-foreground font-medium">Expected Delivery</th>
                  <th className="px-3 py-2 text-foreground font-medium">Status</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {orders.map((po: any) => (
                  <tr key={po.id} className="border-t border-border hover:bg-muted/50">
                    <td className="px-3 py-1.5 font-medium text-foreground">{po.po_number}</td>
                    <td className="px-3 py-1.5 text-muted-foreground">{po.suppliers?.name ?? "—"}</td>
                    <td className="px-3 py-1.5 text-muted-foreground">
                      {po.expected_delivery ? new Date(po.expected_delivery).toLocaleDateString() : "—"}
                    </td>
                    <td className="px-3 py-1.5">
                      <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium capitalize ${STATUS_COLORS[po.status] ?? "bg-slate-100"}`}>
                        {po.status}
                      </span>
                    </td>
                    <td className="px-3 py-1.5">
                      <Link href={`/purchases/orders/${po.id}`} className="text-brand text-xs font-medium">View</Link>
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