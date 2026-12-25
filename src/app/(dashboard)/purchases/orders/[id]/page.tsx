import { notFound } from "next/navigation";
import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import { formatMoney } from "@/lib/money";
import { PO_STATUS_LABELS, PO_STATUS_STYLES } from "@/lib/po-status";
import OrderActions from "./order-actions";

export default async function PurchaseOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Purchases")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Purchases.</p></div>;
  }

  // all at the same time, instead of one after the other
  const [{ data: po }, { data: items }, { data: bills }] = await Promise.all([
    supabase
      .from("purchase_orders")
      .select("*, suppliers(name, phone)")
      .eq("id", id)
      .eq("organization_id", org.id)
      .single(),
    supabase
      .from("purchase_order_items")
      .select("*, products(name, sku)")
      .eq("purchase_order_id", id),
    supabase
      .from("purchase_invoices")
      .select("id, invoice_number, supplier_invoice_number, total, amount_due, created_at")
      .eq("purchase_order_id", id)
      .order("created_at", { ascending: false }),
  ]);

  if (!po) notFound();

  const lines = items ?? [];
  const value = lines.reduce((s: number, i: any) => s + i.quantity * Number(i.unit_cost), 0);

  return (
    <div className="max-w-2xl space-y-3">
      <div>
        <Link prefetch={false} href="/purchases/orders" className="text-xs text-brand">← Back to Orders</Link>
        <div className="flex items-center justify-between gap-2 mt-1">
          <h1 className="text-xl font-bold text-foreground">{po.po_number}</h1>
          <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${PO_STATUS_STYLES[po.status] ?? ""}`}>
            {PO_STATUS_LABELS[po.status] ?? po.status}
          </span>
        </div>
        <p className="text-muted-foreground text-xs">
          {po.suppliers?.name ?? "No supplier"} • Ordered {new Date(po.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}
          {po.expected_delivery ? ` • Expected ${new Date(po.expected_delivery).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}` : ""}
        </p>
        {po.notes && <p className="text-xs text-muted-foreground mt-1">{po.notes}</p>}
      </div>

      <OrderActions poId={po.id} status={po.status} hasBills={(bills ?? []).length > 0} />

      <div className="bg-card border border-border rounded-lg overflow-hidden">
        <h2 className="text-xs font-semibold px-3 py-2 border-b border-border text-foreground">Items</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted text-left">
              <tr>
                <th className="px-3 py-2 text-foreground font-medium">Product</th>
                <th className="px-3 py-2 text-foreground font-medium">Ordered</th>
                <th className="px-3 py-2 text-foreground font-medium">Received</th>
                <th className="px-3 py-2 text-foreground font-medium">Pending</th>
                <th className="px-3 py-2 text-foreground font-medium">Cost</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((i: any) => (
                <tr key={i.id} className="border-t border-border">
                  <td className="px-3 py-1.5 text-foreground">{i.products?.name} <span className="text-muted-foreground">({i.products?.sku})</span></td>
                  <td className="px-3 py-1.5 text-foreground">{i.quantity}</td>
                  <td className="px-3 py-1.5 text-foreground">{i.received_quantity ?? 0}</td>
                  <td className="px-3 py-1.5 text-foreground">{Math.max(i.quantity - (i.received_quantity ?? 0), 0)}</td>
                  <td className="px-3 py-1.5 text-muted-foreground">{formatMoney(i.unit_cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex justify-between text-xs px-3 py-2 border-t border-border">
          <span className="text-muted-foreground">Estimated value (before GST)</span>
          <span className="font-semibold text-foreground">{formatMoney(value)}</span>
        </div>
      </div>

      <div className="bg-card border border-border rounded-lg overflow-hidden">
        <h2 className="text-xs font-semibold px-3 py-2 border-b border-border text-foreground">Supplier Bills</h2>
        {!bills || bills.length === 0 ? (
          <p className="p-4 text-muted-foreground text-xs">No bill added yet. Stock stays unchanged until a bill is confirmed.</p>
        ) : (
          <div className="divide-y divide-border">
            {bills.map((b: any) => (
              <Link prefetch={false} key={b.id} href={`/purchases/${b.id}`} className="flex items-center justify-between gap-2 p-3 text-xs hover:bg-muted/50">
                <span className="text-foreground">
                  {b.supplier_invoice_number ? `Bill ${b.supplier_invoice_number}` : b.invoice_number}
                  <span className="text-muted-foreground"> • {new Date(b.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</span>
                </span>
                <span className="text-foreground font-medium whitespace-nowrap">
                  {formatMoney(b.total)}{Number(b.amount_due) > 0 ? <span className="text-red-600"> • {formatMoney(b.amount_due)} due</span> : ""}
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}