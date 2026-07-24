import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";

export default async function PurchasesPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: invoices } = await supabase
    .from("purchase_invoices")
    .select("*, suppliers(name)")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground">Purchases</h1>
          <p className="text-muted-foreground text-sm md:text-base">All stock purchases from suppliers.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/purchases/orders" className="border border-border rounded-lg px-4 py-2 text-sm font-medium text-center text-foreground">Purchase Orders</Link>
          <Link href="/purchases/add" className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium text-center">+ New Purchase</Link>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card">
        {!invoices || invoices.length === 0 ? (
          <p className="text-muted-foreground p-8">No purchases yet. Click "New Purchase" to record your first one.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="p-4 whitespace-nowrap text-foreground">Invoice #</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Supplier</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Date</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Total</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Paid</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Due</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv: any) => (
                  <tr key={inv.id} className="border-t border-border">
                    <td className="p-4 font-medium whitespace-nowrap text-foreground">{inv.invoice_number}</td>
                    <td className="p-4 whitespace-nowrap text-foreground">{inv.suppliers?.name ?? "—"}</td>
                    <td className="p-4 whitespace-nowrap text-foreground">{new Date(inv.created_at).toLocaleDateString()}</td>
                    <td className="p-4 whitespace-nowrap text-foreground">₹{inv.total}</td>
                    <td className="p-4 whitespace-nowrap text-foreground">₹{inv.amount_paid}</td>
                    <td className="p-4 whitespace-nowrap">
                      {inv.amount_due > 0 ? <span className="text-red-600 font-medium">₹{inv.amount_due}</span> : <span className="text-foreground">₹0</span>}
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