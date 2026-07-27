import { notFound } from "next/navigation";
import { getCurrentOrg } from "@/lib/get-current-org";
import POActions from "./po-actions";

export default async function PurchaseOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, org } = await getCurrentOrg();

  const { data: po } = await supabase
    .from("purchase_orders")
    .select("*, suppliers(name, phone)")
    .eq("id", id)
    .eq("organization_id", org.id)
    .single();

  if (!po) notFound();

  const { data: items } = await supabase
    .from("purchase_order_items")
    .select("*, products(name, sku)")
    .eq("purchase_order_id", id);

  const total = (items ?? []).reduce((sum, i: any) => sum + i.quantity * Number(i.unit_cost), 0);

  return (
    <div className="max-w-2xl space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">{po.po_number}</h1>
        <p className="text-muted-foreground text-xs">{po.suppliers?.name ?? "No supplier"} — status: {po.status}</p>
      </div>

      <div className="bg-card border border-border rounded-lg p-4">
        <table className="w-full text-xs mb-3">
          <thead>
            <tr className="text-left border-b border-border">
              <th className="pb-2 text-foreground font-medium">Item</th>
              <th className="pb-2 text-foreground font-medium">Qty</th>
              <th className="pb-2 text-right text-foreground font-medium">Cost</th>
            </tr>
          </thead>
          <tbody>
            {items?.map((item: any) => (
              <tr key={item.id} className="border-b border-border">
                <td className="py-1.5 text-foreground">{item.products?.name} <span className="text-muted-foreground">({item.products?.sku})</span></td>
                <td className="py-1.5 text-foreground">{item.quantity}</td>
                <td className="py-1.5 text-right text-foreground">₹{(item.quantity * Number(item.unit_cost)).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex justify-between font-bold text-sm text-foreground">
          <span>Total</span>
          <span>₹{total.toFixed(2)}</span>
        </div>
      </div>

      <POActions poId={po.id} status={po.status} total={total} />
    </div>
  );
}