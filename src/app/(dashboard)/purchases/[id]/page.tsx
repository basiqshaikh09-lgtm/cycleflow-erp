import { notFound } from "next/navigation";
import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import PurchaseAttachments from "./purchase-attachments";

export default async function PurchaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, org } = await getCurrentOrg();

  const { data: invoice } = await supabase
    .from("purchase_invoices")
    .select("*, suppliers(name, phone, gst)")
    .eq("id", id)
    .eq("organization_id", org.id)
    .single();

  if (!invoice) notFound();

  const { data: items } = await supabase
    .from("purchase_invoice_items")
    .select("*, products(name, sku, hsn)")
    .eq("purchase_invoice_id", id);

  const { data: attachments } = await supabase
    .from("purchase_invoice_attachments")
    .select("*")
    .eq("purchase_invoice_id", id)
    .order("created_at", { ascending: false });

  return (
    <div className="max-w-2xl space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <Link href="/purchases" className="text-xs text-brand">← Back to Purchases</Link>
          <h1 className="text-xl font-bold text-foreground mt-1">{invoice.invoice_number}</h1>
          <p className="text-muted-foreground text-xs">{invoice.suppliers?.name ?? "No supplier"}</p>
        </div>
        <a href={`/purchase-bill/${invoice.id}`} target="_blank" rel="noopener noreferrer" className="text-brand text-xs font-medium">
          View / Print Bill
        </a>
      </div>

      <div className="bg-card border border-border rounded-lg p-4 text-xs space-y-1">
        <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span className="text-foreground">₹{invoice.subtotal}</span></div>
        <div className="flex justify-between"><span className="text-muted-foreground">Discount</span><span className="text-foreground">-₹{invoice.discount}</span></div>
        <div className="flex justify-between"><span className="text-muted-foreground">Tax</span><span className="text-foreground">₹{invoice.tax}</span></div>
        <div className="flex justify-between font-semibold"><span className="text-foreground">Total</span><span className="text-foreground">₹{invoice.total}</span></div>
        <div className="flex justify-between"><span className="text-muted-foreground">Paid</span><span className="text-foreground">₹{invoice.amount_paid}</span></div>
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

      <PurchaseAttachments
        organizationId={org.id}
        purchaseInvoiceId={invoice.id}
        initialAttachments={attachments ?? []}
      />
    </div>
  );
}