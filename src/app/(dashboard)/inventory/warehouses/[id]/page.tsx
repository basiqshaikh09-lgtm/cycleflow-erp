import { notFound } from "next/navigation";
import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { fetchAll } from "@/lib/fetch-all";

export default async function WarehouseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, org } = await getCurrentOrg();

  // all at the same time, instead of one after the other
  const [{ data: warehouse }, stock] = await Promise.all([
    supabase
      .from("warehouses")
      .select("*")
      .eq("id", id)
      .eq("organization_id", org.id)
      .single(),
    fetchAll<any>((from, to) =>
      supabase
        .from("warehouse_stock")
        .select("product_id, quantity, products(id, name, sku)")
        .eq("warehouse_id", id)
        .gt("quantity", 0)
        .order("quantity", { ascending: false })
        .order("product_id")
        .range(from, to)
    ),
  ]);

  if (!warehouse) notFound();

  const totalUnits = (stock ?? []).reduce((sum, s) => sum + s.quantity, 0);

  return (
    <div className="max-w-2xl space-y-3">
      <div>
        <Link prefetch={false} href="/inventory" className="text-xs text-brand">← Back to Inventory</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">{warehouse.name}</h1>
        <p className="text-muted-foreground text-xs">{warehouse.address ?? "No address set"} — {totalUnits} units total</p>
      </div>

      <div className="rounded-lg border border-border bg-card">
        {!stock || stock.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">No stock recorded in this warehouse yet.</p>
        ) : (
          <table className="w-full text-xs">
            <thead className="bg-muted text-left">
              <tr>
                <th className="px-3 py-2 text-foreground font-medium">Product</th>
                <th className="px-3 py-2 text-foreground font-medium">SKU</th>
                <th className="px-3 py-2 text-right text-foreground font-medium">Quantity</th>
              </tr>
            </thead>
            <tbody>
              {stock.map((s: any, i: number) => (
                <tr key={i} className="border-t border-border">
                  <td className="px-3 py-1.5 font-medium text-foreground">{s.products?.name}</td>
                  <td className="px-3 py-1.5 text-muted-foreground">{s.products?.sku}</td>
                  <td className="px-3 py-1.5 text-right text-foreground">{s.quantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}