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
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{po.po_number}</h1>
        <p className="text-slate-500">{po.suppliers?.name ?? "No supplier"} — status: {po.status}</p>
      </div>

      <div className="bg-white rounded-2xl border p-6">
        <table className="w-full text-sm mb-4">
          <thead>
            <tr className="text-left border-b">
              <th className="pb-2">Item</th>
              <th className="pb-2">Qty</th>
              <th className="pb-2 text-right">Cost</th>
            </tr>
          </thead>
          <tbody>
            {items?.map((item: any) => (
              <tr key={item.id} className="border-b">
                <td className="py-2">{item.products?.name} <span className="text-slate-400 text-xs">({item.products?.sku})</span></td>
                <td className="py-2">{item.quantity}</td>
                <td className="py-2 text-right">₹{(item.quantity * Number(item.unit_cost)).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex justify-between font-bold text-lg">
          <span>Total</span>
          <span>₹{total.toFixed(2)}</span>
        </div>
      </div>

      <POActions poId={po.id} status={po.status} total={total} />
    </div>
  );
}