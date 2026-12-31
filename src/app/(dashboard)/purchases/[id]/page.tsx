import { notFound } from "next/navigation";
import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import { formatMoney } from "@/lib/money";
import ReturnedTag from "@/components/returned-tag";
import PurchaseAttachments from "./purchase-attachments";

export default async function PurchaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Purchases")) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">You don&apos;t have access to Purchases.</p>
      </div>
    );
  }

  // all at the same time, instead of one after the other
  const [{ data: invoice }, { data: items }, { data: attachments }, { data: returns }] = await Promise.all([
    supabase
      .from("purchase_invoices")
      .select("*, suppliers(name, phone, gst)")
      .eq("id", id)
      .eq("organization_id", org.id)
      .single(),
    supabase
      .from("purchase_invoice_items")
      .select("*, products(name, sku, hsn)")
      .eq("purchase_invoice_id", id),
    supabase
      .from("purchase_invoice_attachments")
      .select("*")
      .eq("purchase_invoice_id", id)
      .order("created_at", { ascending: false }),
    // returns to the supplier (debit notes)
    supabase
      .from("debit_notes")
      .select("id, debit_note_number, created_at, reason, total, tax_amount, applied_to_due, cash_refund, debit_note_items(quantity, products(name))")
      .eq("purchase_invoice_id", id)
      .eq("organization_id", org.id)
      .order("created_at", { ascending: true }),
  ]);

  if (!invoice) notFound();

  const bought = (items ?? []).reduce((s: number, i: any) => s + Number(i.quantity), 0);
  const returnedQty = (returns ?? []).reduce(
    (s: number, n: any) => s + (n.debit_note_items ?? []).reduce((x: number, i: any) => x + Number(i.quantity), 0),
    0
  );
  const returnedValue = (returns ?? []).reduce((s: number, n: any) => s + Number(n.total), 0);
  const canReturn = role !== "mechanic" && returnedQty < bought;

  return (
    <div className="max-w-2xl space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <Link prefetch={false} href="/purchases" className="text-xs text-brand">← Back to Purchases</Link>
          <h1 className="text-xl font-bold text-foreground mt-1">{invoice.invoice_number} <ReturnedTag state={returnedQty <= 0 ? "none" : returnedQty >= bought ? "all" : "part"} /></h1>
          <p className="text-muted-foreground text-xs">
            {invoice.suppliers?.name ?? "No supplier"}
            {invoice.supplier_invoice_number ? ` • Supplier bill ${invoice.supplier_invoice_number}` : ""}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <a href={`/purchase-bill/${invoice.id}`} target="_blank" rel="noopener noreferrer" className="text-brand text-xs font-medium">
            View / Print Bill
          </a>
          {canReturn && (
            <Link prefetch={false} href={`/purchases/${invoice.id}/return`} className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-foreground">
              Return goods
            </Link>
          )}
        </div>
      </div>

      <div className="bg-card border border-border rounded-lg p-4 text-xs space-y-1">
        <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span className="text-foreground">₹{invoice.subtotal}</span></div>
        <div className="flex justify-between"><span className="text-muted-foreground">Discount</span><span className="text-foreground">-₹{invoice.discount}</span></div>
        <div className="flex justify-between"><span className="text-muted-foreground">Tax</span><span className="text-foreground">₹{invoice.tax}</span></div>
        <div className="flex justify-between font-semibold"><span className="text-foreground">Total</span><span className="text-foreground">₹{invoice.total}</span></div>
        <div className="flex justify-between"><span className="text-muted-foreground">Paid</span><span className="text-foreground">₹{invoice.amount_paid}</span></div>
        {returnedValue > 0 && (
          <div className="flex justify-between"><span className="text-muted-foreground">Returned to supplier</span><span className="text-foreground">-{formatMoney(returnedValue)}</span></div>
        )}
        {Number(invoice.amount_due) > 0 && (
          <div className="flex justify-between font-medium"><span className="text-red-600">Due</span><span className="text-red-600">₹{invoice.amount_due}</span></div>
        )}
      </div>

      <div className="bg-card border border-border rounded-lg overflow-hidden">
        <h2 className="text-xs font-semibold px-3 py-2 border-b border-border text-foreground">Items</h2>
        <table className="w-full text-xs">
          <thead className="bg-muted text-left">
            <tr>
              <th className="px-3 py-2 text-foreground font-medium">Product</th>
              <th className="px-3 py-2 text-foreground font-medium">Qty</th>
              <th className="px-3 py-2 text-foreground font-medium">Cost</th>
              <th className="px-3 py-2 text-foreground font-medium">GST</th>
            </tr>
          </thead>
          <tbody>
            {(items ?? []).map((item: any) => (
              <tr key={item.id} className="border-t border-border">
                <td className="px-3 py-1.5 text-foreground">{item.products?.name} <span className="text-muted-foreground">({item.products?.sku})</span></td>
                <td className="px-3 py-1.5 text-foreground">{item.quantity}</td>
                <td className="px-3 py-1.5 text-foreground">₹{item.unit_cost}</td>
                <td className="px-3 py-1.5 text-muted-foreground">{item.tax_rate ?? "—"}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {(returns ?? []).length > 0 && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <h2 className="text-xs font-semibold px-3 py-2 border-b border-border text-foreground">Returned to supplier</h2>
          <div className="divide-y divide-border">
            {(returns ?? []).map((n: any) => (
              <div key={n.id} className="px-3 py-2 text-xs space-y-0.5">
                <div className="flex justify-between">
                  <span className="font-medium text-foreground">{n.debit_note_number}</span>
                  <span className="text-foreground">{formatMoney(n.total)}</span>
                </div>
                <p className="text-muted-foreground">
                  {new Date(n.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}
                  {" • "}
                  {(n.debit_note_items ?? []).map((i: any) => `${i.products?.name ?? "Item"} × ${i.quantity}`).join(", ")}
                  {n.reason ? ` • ${n.reason}` : ""}
                </p>
                <p className="text-muted-foreground">
                  GST given back {formatMoney(n.tax_amount)}
                  {Number(n.applied_to_due) > 0 ? ` • Off the due ${formatMoney(n.applied_to_due)}` : ""}
                  {Number(n.cash_refund) > 0 ? ` • Cash back ${formatMoney(n.cash_refund)}` : ""}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <PurchaseAttachments
        organizationId={org.id}
        purchaseInvoiceId={invoice.id}
        initialAttachments={attachments ?? []}
      />
    </div>
  );
}
