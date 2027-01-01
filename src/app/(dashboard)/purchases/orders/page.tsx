import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import { formatMoney } from "@/lib/money";
import { PO_STATUS_LABELS, PO_STATUS_STYLES } from "@/lib/po-status";
import AutoFilters from "@/components/auto-filters";

import { toPage } from "@/lib/page-number";
const PAGE_SIZE = 20;

export default async function PurchaseOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; status?: string; supplier?: string }>;
}) {
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Purchases")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Purchases.</p></div>;
  }

  const params = await searchParams;
  const page = toPage(params.page);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;
  const q = (params.q ?? "").trim();

  const { data: suppliers } = await supabase
    .from("suppliers")
    .select("id, name")
    .eq("organization_id", org.id)
    .order("name");

  let query = supabase
    .from("purchase_orders")
    .select("*, suppliers(name), purchase_order_items(quantity, received_quantity, unit_cost)", { count: "exact" })
    .eq("organization_id", org.id);

  if (q) query = query.ilike("po_number", `%${q}%`);
  if (params.status) query = query.eq("status", params.status);
  if (params.supplier) query = query.eq("supplier_id", params.supplier);

  const { data: orders, count } = await query
    .order("created_at", { ascending: false }).order("id")
    .range(from, to);

  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));

  function pageLink(p: number) {
    const sp = new URLSearchParams();
    Object.entries({ ...params, page: String(p) }).forEach(([k, v]) => { if (v) sp.set(k, v as string); });
    return `/purchases/orders?${sp.toString()}`;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <Link prefetch={false} href="/purchases" className="text-xs text-brand">← Back to Purchases</Link>
          <h1 className="text-xl font-bold text-foreground mt-1">Purchase Orders</h1>
          <p className="text-muted-foreground text-xs">Orders placed with suppliers. Stock is added only when the supplier's bill is confirmed.</p>
        </div>
        <Link prefetch={false} href="/purchases/orders/add" className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium text-center">
          + New Order
        </Link>
      </div>

      <AutoFilters
        fields={[
          { name: "q", type: "search", placeholder: "Search order number..." },
          {
            name: "status", type: "select", placeholder: "All statuses",
            options: [
              { value: "draft", label: "Draft" },
              { value: "sent", label: "Ordered" },
              { value: "partially_received", label: "Partially received" },
              { value: "received", label: "Received" },
              { value: "cancelled", label: "Cancelled" },
            ],
          },
          {
            name: "supplier", type: "select", placeholder: "All suppliers",
            options: (suppliers ?? []).map((s) => ({ value: s.id, label: s.name })),
          },
        ]}
      />

      <div className="rounded-lg border border-border bg-card">
        {!orders || orders.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">No purchase orders found.</p>
        ) : (
          <div className="divide-y divide-border">
            {orders.map((o: any) => {
              const items = o.purchase_order_items ?? [];
              const ordered = items.reduce((s: number, i: any) => s + i.quantity, 0);
              const received = items.reduce((s: number, i: any) => s + (i.received_quantity ?? 0), 0);
              const value = items.reduce((s: number, i: any) => s + i.quantity * Number(i.unit_cost), 0);
              return (
                <Link prefetch={false} key={o.id} href={`/purchases/orders/${o.id}`} className="block p-3 hover:bg-muted/50">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-sm text-foreground">{o.po_number}</span>
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium ${PO_STATUS_STYLES[o.status] ?? ""}`}>
                      {PO_STATUS_LABELS[o.status] ?? o.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground mt-1">
                    <span className="truncate">{o.suppliers?.name ?? "No supplier"} • {new Date(o.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</span>
                    <span className="whitespace-nowrap">{received}/{ordered} units • {formatMoney(value)}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex justify-center gap-2">
          {page > 1 && <Link prefetch={false} href={pageLink(page - 1)} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Previous</Link>}
          <span className="px-3 py-1.5 text-xs text-muted-foreground">Page {page} of {totalPages}</span>
          {page < totalPages && <Link prefetch={false} href={pageLink(page + 1)} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Next</Link>}
        </div>
      )}
    </div>
  );
}