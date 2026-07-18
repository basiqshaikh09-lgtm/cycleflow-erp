import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";

export default async function SalesPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: invoices } = await supabase
    .from("sales_invoices")
    .select("*, customers(name)")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Sales</h1>
          <p className="text-slate-500">All invoices for your organization.</p>
        </div>

        <Link
          href="/sales/pos"
          className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium"
        >
          + New Sale
        </Link>
      </div>

      <div className="rounded-2xl border bg-white overflow-hidden">
        {!invoices || invoices.length === 0 ? (
          <p className="text-slate-600 p-8">
            No sales yet. Click "New Sale" to create your first invoice.
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th className="p-4">Invoice #</th>
                <th className="p-4">Customer</th>
                <th className="p-4">Date</th>
                <th className="p-4">Total</th>
                <th className="p-4">Paid</th>
                <th className="p-4">Due</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv: any) => (
                <tr key={inv.id} className="border-t">
                  <td className="p-4 font-medium">{inv.invoice_number}</td>
                  <td className="p-4">{inv.customers?.name ?? "Walk-in"}</td>
                  <td className="p-4">
                    {new Date(inv.created_at).toLocaleDateString()}
                  </td>
                  <td className="p-4">₹{inv.total}</td>
                  <td className="p-4">₹{inv.amount_paid}</td>
                  <td className="p-4">
                    {inv.amount_due > 0 ? (
                      <span className="text-red-600 font-medium">
                        ₹{inv.amount_due}
                      </span>
                    ) : (
                      "₹0"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}