import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700",
  sent: "bg-blue-100 text-blue-700",
  received: "bg-green-100 text-green-700",
  cancelled: "bg-red-100 text-red-700",
};

export default async function PurchaseOrdersPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: orders } = await supabase
    .from("purchase_orders")
    .select("*, suppliers(name)")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Purchase Orders</h1>
          <p className="text-slate-500 text-sm">Raise POs before receiving stock and billing.</p>
        </div>
        <Link href="/purchases/orders/add" className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium text-center">
          + New Purchase Order
        </Link>
      </div>

      <div className="rounded-2xl border bg-white">
        {!orders || orders.length === 0 ? (
          <p className="text-slate-600 p-8">No purchase orders yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left">
                <tr>
                  <th className="p-4 whitespace-nowrap">PO #</th>
                  <th className="p-4 whitespace-nowrap">Supplier</th>
                  <th className="p-4 whitespace-nowrap">Expected Delivery</th>
                  <th className="p-4 whitespace-nowrap">Status</th>
                  <th className="p-4"></th>
                </tr>
              </thead>
              <tbody>
                {orders.map((po: any) => (
                  <tr key={po.id} className="border-t">
                    <td className="p-4 font-medium whitespace-nowrap">{po.po_number}</td>
                    <td className="p-4 whitespace-nowrap">{po.suppliers?.name ?? "—"}</td>
                    <td className="p-4 whitespace-nowrap">
                      {po.expected_delivery ? new Date(po.expected_delivery).toLocaleDateString() : "—"}
                    </td>
                    <td className="p-4 whitespace-nowrap">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium capitalize ${STATUS_COLORS[po.status] ?? "bg-slate-100"}`}>
                        {po.status}
                      </span>
                    </td>
                    <td className="p-4">
                      <Link href={`/purchases/orders/${po.id}`} className="text-blue-600 text-sm font-medium">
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