import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";

export default async function QuotationsPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: quotations } = await supabase
    .from("sales_invoices")
    .select("*, customers(name)")
    .eq("organization_id", org.id)
    .eq("type", "quotation")
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Quotations</h1>
          <p className="text-slate-500 text-sm">
            Estimates that haven't been converted to invoices yet.
          </p>
        </div>
        <Link
          href="/sales/quotations/add"
          className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium text-center"
        >
          + New Quotation
        </Link>
      </div>

      <div className="rounded-2xl border bg-white">
        {!quotations || quotations.length === 0 ? (
          <p className="text-slate-600 p-8">No quotations yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left">
                <tr>
                  <th className="p-4 whitespace-nowrap">Quote #</th>
                  <th className="p-4 whitespace-nowrap">Customer</th>
                  <th className="p-4 whitespace-nowrap">Total</th>
                  <th className="p-4 whitespace-nowrap">Status</th>
                  <th className="p-4"></th>
                </tr>
              </thead>
              <tbody>
                {quotations.map((q: any) => (
                  <tr key={q.id} className="border-t">
                    <td className="p-4 font-medium whitespace-nowrap">{q.invoice_number}</td>
                    <td className="p-4 whitespace-nowrap">{q.customers?.name ?? "—"}</td>
                    <td className="p-4 whitespace-nowrap">₹{q.total}</td>
                    <td className="p-4 whitespace-nowrap">
                      {q.converted_to_invoice_id ? (
                        <span className="text-green-600 font-medium">Converted</span>
                      ) : (
                        <span className="text-slate-500">Pending</span>
                      )}
                    </td>
                    <td className="p-4">
                      <Link href={`/sales/quotations/${q.id}`} className="text-blue-600 text-sm font-medium">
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