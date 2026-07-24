import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";

const PAGE_SIZE = 20;

export default async function SalesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { supabase, org } = await getCurrentOrg();
  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? "1"));
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const { data: invoices, count } = await supabase
    .from("sales_invoices")
    .select("*, customers(name)", { count: "exact" })
    .eq("organization_id", org.id)
    .eq("type", "invoice")
    .order("created_at", { ascending: false })
    .range(from, to);

  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground">Sales</h1>
          <p className="text-muted-foreground text-sm md:text-base">{count ?? 0} total invoices.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/sales/quotations" className="border border-border rounded-lg px-4 py-2 text-sm font-medium text-center text-foreground">Quotations</Link>
          <Link href="/sales/returns" className="border border-border rounded-lg px-4 py-2 text-sm font-medium text-center text-foreground">Returns</Link>
          <Link href="/sales/pos" className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium text-center">+ New Sale</Link>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card">
        {!invoices || invoices.length === 0 ? (
          <p className="text-muted-foreground p-8">No sales yet. Click "New Sale" to create your first invoice.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="p-4 whitespace-nowrap text-foreground">Invoice #</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Customer</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Date</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Total</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Paid</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Due</th>
                  <th className="p-4"></th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv: any) => (
                  <tr key={inv.id} className="border-t border-border">
                    <td className="p-4 font-medium whitespace-nowrap text-foreground">{inv.invoice_number}</td>
                    <td className="p-4 whitespace-nowrap text-foreground">{inv.customers?.name ?? "Walk-in"}</td>
                    <td className="p-4 whitespace-nowrap text-foreground">{new Date(inv.created_at).toLocaleDateString()}</td>
                    <td className="p-4 whitespace-nowrap text-foreground">₹{inv.total}</td>
                    <td className="p-4 whitespace-nowrap text-foreground">₹{inv.amount_paid}</td>
                    <td className="p-4 whitespace-nowrap">
                      {inv.amount_due > 0 ? <span className="text-red-600 font-medium">₹{inv.amount_due}</span> : <span className="text-foreground">₹0</span>}
                    </td>
                    <td className="p-4">
                      <Link href={`/sales/${inv.id}/return`} className="text-blue-600 text-sm font-medium whitespace-nowrap">Return</Link>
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
          {page > 1 && <Link href={`/sales?page=${page - 1}`} className="border border-border rounded-lg px-4 py-2 text-sm text-foreground">Previous</Link>}
          <span className="px-4 py-2 text-sm text-muted-foreground">Page {page} of {totalPages}</span>
          {page < totalPages && <Link href={`/sales?page=${page + 1}`} className="border border-border rounded-lg px-4 py-2 text-sm text-foreground">Next</Link>}
        </div>
      )}
    </div>
  );
}