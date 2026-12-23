import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import { formatMoney } from "@/lib/money";

export default async function PurchaseReturnsPage() {
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Purchases")) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">You don&apos;t have access to Purchases.</p>
      </div>
    );
  }

  const { data: notes } = await supabase
    .from("debit_notes")
    .select("id, debit_note_number, created_at, reason, total, tax_amount, applied_to_due, cash_refund, purchase_invoice_id, suppliers(name), purchase_invoices(invoice_number)")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false })
    .limit(200);

  return (
    <div className="space-y-3">
      <div>
        <Link prefetch={false} href="/purchases" className="text-xs text-brand">← Back to Purchases</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">Returns to Suppliers</h1>
        <p className="text-muted-foreground text-xs">Debit notes. To return goods, open the purchase bill and press &quot;Return goods&quot;.</p>
      </div>

      <div className="rounded-lg border border-border bg-card">
        {!notes || notes.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">No returns to suppliers yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Debit Note #</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Date</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Bill</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Supplier</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium">Reason</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium text-right">GST</th>
                  <th className="px-3 py-2 whitespace-nowrap text-foreground font-medium text-right">Value</th>
                </tr>
              </thead>
              <tbody>
                {notes.map((n: any) => (
                  <tr key={n.id} className="border-t border-border">
                    <td className="px-3 py-1.5 font-medium whitespace-nowrap text-foreground">{n.debit_note_number}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{new Date(n.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      <Link prefetch={false} href={`/purchases/${n.purchase_invoice_id}`} className="text-brand">{n.purchase_invoices?.invoice_number ?? "—"}</Link>
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{n.suppliers?.name ?? "—"}</td>
                    <td className="px-3 py-1.5 text-muted-foreground">{n.reason ?? "—"}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-right text-muted-foreground">{formatMoney(n.tax_amount)}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-right text-foreground">{formatMoney(n.total)}</td>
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
