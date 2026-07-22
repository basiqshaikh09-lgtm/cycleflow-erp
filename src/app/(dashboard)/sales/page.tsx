import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";

export default async function SalesPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: invoices } = await supabase
    .from("sales_invoices")
    .select("*, customers(name)")
    .eq("organization_id", org.id)
    .eq("type", "invoice")
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Sales</h1>
          <p className="text-slate-500 text-sm md:text-base">
            All invoices for your organization.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/sales/quotations" className="border rounded-lg px-4 py-2 text-sm font-medium text-center">
            Quotations
          </Link>
          <Link href="/sales/returns" className="border rounded-lg px-4 py-2 text-sm font-medium text-center">
            Returns
          </Link>
          <Link href="/sales/pos" className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium text-center">
            + New Sale
          </Link>
        </div>
      </div>

      <div className="rounded-2xl border bg-white">
        {!invoices || invoices.length === 0 ? (
          <p className="text-slate-600 p-8">
            No sales yet. Click "New Sale" to create your first invoice.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left">
                <tr>
                  <th className="p-4 whitespace-nowrap">Invoice #</th>
                  <th className="p-4 whitespace-nowrap">Customer</th>
                  <th className="p-4 whitespace-nowrap">Date</th>
                  <th className="p-4 whitespace-nowrap">Total</th>
                  <th className="p-4 whitespace-nowrap">Paid</th>
                  <th className="p-4 whitespace-nowrap">Due</th>
                  <th className="p-4"></th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv: any) => (
                  <tr key={inv.id} className="border-t">
                    <td className="p-4 font-medium whitespace-nowrap">{inv.invoice_number}</td>
                    <td className="p-4 whitespace-nowrap">{inv.customers?.name ?? "Walk-in"}</td>
                    <td className="p-4 whitespace-nowrap">{new Date(inv.created_at).toLocaleDateString()}</td>
                    <td className="p-4 whitespace-nowrap">₹{inv.total}</td>
                    <td className="p-4 whitespace-nowrap">₹{inv.amount_paid}</td>
                    <td className="p-4 whitespace-nowrap">
                      {inv.amount_due > 0 ? (
                        <span className="text-red-600 font-medium">₹{inv.amount_due}</span>
                      ) : (
                        "₹0"
                      )}
                    </td>
                    <td className="p-4">
                      <Link href={`/sales/${inv.id}/return`} className="text-blue-600 text-sm font-medium whitespace-nowrap">
                        Return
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