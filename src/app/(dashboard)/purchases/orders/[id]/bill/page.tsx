import { notFound } from "next/navigation";
import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import BillForm from "./bill-form";
import { fetchAll } from "@/lib/fetch-all";

export default async function AddPurchaseBillPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Purchases")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Purchases.</p></div>;
  }

  const { data: po } = await supabase
    .from("purchase_orders")
    .select("id, po_number, status, suppliers(name)")
    .eq("id", id)
    .eq("organization_id", org.id)
    .single();

  if (!po) notFound();

  if (po.status !== "sent" && po.status !== "partially_received") {
    return (
      <div className="max-w-xl space-y-2">
        <Link prefetch={false} href={`/purchases/orders/${id}`} className="text-xs text-brand">← Back to order</Link>
        <div className="bg-card border border-border rounded-lg p-6">
          <p className="text-muted-foreground text-xs">
            A bill can only be added to an order that is marked Ordered or Partially received.
          </p>
        </div>
      </div>
    );
  }

  const { data: items } = await supabase
    .from("purchase_order_items")
    .select("product_id, quantity, received_quantity, unit_cost, products(name, sku, gst_rate)")
    .eq("purchase_order_id", id);

  const catalog = await fetchAll<any>((from, to) =>
    supabase
      .from("products")
      .select("id, name, sku, purchase_price, gst_rate")
      .eq("organization_id", org.id)
      .order("name")
      .order("id")
      .range(from, to)
  );

  const orderItems = (items ?? []).map((i: any) => ({
    product_id: i.product_id as string,
    name: i.products?.name as string,
    sku: i.products?.sku as string,
    ordered: Number(i.quantity),
    received: Number(i.received_quantity ?? 0),
    unit_cost: Number(i.unit_cost),
    gst_rate: Number(i.products?.gst_rate ?? 18),
  }));

  return (
    <BillForm
      organizationId={org.id}
      purchaseOrderId={po.id}
      poNumber={po.po_number}
      supplierName={(po.suppliers as any)?.name ?? "No supplier"}
      orderItems={orderItems}
      catalog={(catalog ?? []).map((p: any) => ({
        id: p.id, name: p.name, sku: p.sku,
        purchase_price: Number(p.purchase_price), gst_rate: Number(p.gst_rate ?? 18),
      }))}
    />
  );
}
