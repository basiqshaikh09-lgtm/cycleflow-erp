import { getCurrentOrg } from "@/lib/get-current-org";
import AutoFilters from "@/components/auto-filters";
import { istStart, istEnd } from "@/lib/dates";
import { toPage } from "@/lib/page-number";
import Link from "next/link";

const PAGE_SIZE = 50;
const MOVEMENT_TYPES = ["sale", "bill_edit", "purchase", "repair", "return", "purchase_return", "opening", "restock", "transfer_in", "transfer_out", "damaged", "lost", "found", "correction"];

export default async function StockLedgerPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; type?: string; page?: string }>;
}) {
  const { supabase, org } = await getCurrentOrg();
  const params = await searchParams;

  let query = supabase
    .from("stock_ledger")
    .select("*, products(name, sku), warehouses(name)", { count: "exact" })
    .eq("organization_id", org.id);

  if (params.from) query = query.gte("created_at", istStart(params.from));
  if (params.to) query = query.lte("created_at", istEnd(params.to));
  if (params.type) query = query.eq("type", params.type);

  const page = toPage(params.page);
  const { data: entries, count } = await query.order("created_at", { ascending: false }).order("id").range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const pageLink = (p: number) => {
    const sp = new URLSearchParams({ page: String(p) });
    (["from", "to", "type"] as const).forEach((k) => { if (params[k]) sp.set(k, params[k]!); });
    return `/inventory/stock-ledger?${sp.toString()}`;
  };

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">Stock History</h1>
        <p className="text-muted-foreground text-xs">Every stock movement across all products and warehouses</p>
      </div>

      <AutoFilters
        fields={[
          { name: "from", type: "date", placeholder: "From date" },
          { name: "to", type: "date", placeholder: "To date" },
          {
            name: "type", type: "select", placeholder: "All types",
            options: MOVEMENT_TYPES.map((t) => ({ value: t, label: t.replace(/_/g, " ") })),
          },
        ]}
      />

      <div className="rounded-lg border border-border bg-card">
        {!entries || entries.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">No stock movements found for this filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="px-3 py-2 text-foreground font-medium">Date</th>
                  <th className="px-3 py-2 text-foreground font-medium">Product</th>
                  <th className="px-3 py-2 text-foreground font-medium">Warehouse</th>
                  <th className="px-3 py-2 text-foreground font-medium">Type</th>
                  <th className="px-3 py-2 text-foreground font-medium">Change</th>
                  <th className="px-3 py-2 text-foreground font-medium">Balance</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e: any) => (
                  <tr key={e.id} className="border-t border-border hover:bg-muted/50">
                    <td className="px-3 py-1.5 text-muted-foreground whitespace-nowrap">{new Date(e.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                    <td className="px-3 py-1.5 text-foreground">{e.products?.name} <span className="text-muted-foreground">({e.products?.sku})</span></td>
                    <td className="px-3 py-1.5 text-muted-foreground">{e.warehouses?.name}</td>
                    <td className="px-3 py-1.5 capitalize text-muted-foreground">{String(e.type).replace(/_/g, " ")}</td>
                    <td className={e.quantity >= 0 ? "px-3 py-1.5 text-green-600 font-medium" : "px-3 py-1.5 text-red-600 font-medium"}>
                      {e.quantity >= 0 ? `+${e.quantity}` : e.quantity}
                    </td>
                    <td className="px-3 py-1.5 text-foreground">{e.balance_after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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