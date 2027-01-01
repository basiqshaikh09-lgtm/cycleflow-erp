import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import PurchasesTable from "./purchases-table";
import AutoFilters from "@/components/auto-filters";

import { toPage } from "@/lib/page-number";
const PAGE_SIZE = 20;

export default async function PurchasesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; supplier?: string; status?: string; from?: string; to?: string }>;
}) {
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Purchases")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Purchases.</p></div>;
  }

  const params = await searchParams;
  const page = toPage(params.page);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;
  const q = (params.q ?? "").replace(/[,()%*\\]/g, " ").trim();

  const { data: suppliers } = await supabase
    .from("suppliers")
    .select("id, name")
    .eq("organization_id", org.id)
    .order("name");

  let query = supabase
    .from("purchase_invoices")
    .select("*, suppliers(name)", { count: "exact" })
    .eq("organization_id", org.id);

  if (q) query = query.or(`invoice_number.ilike.%${q}%,supplier_invoice_number.ilike.%${q}%`);
  if (params.supplier) query = query.eq("supplier_id", params.supplier);
  if (params.status === "due") query = query.gt("amount_due", 0);
  if (params.status === "paid") query = query.eq("amount_due", 0);
  if (params.from) query = query.gte("created_at", `${params.from}T00:00:00+05:30`);
  if (params.to) query = query.lte("created_at", `${params.to}T23:59:59.999+05:30`);

  const { data: invoices, count } = await query
    .order("created_at", { ascending: false }).order("id")
    .range(from, to);

  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));

  function pageLink(p: number) {
    const sp = new URLSearchParams();
    Object.entries({ ...params, page: String(p) }).forEach(([k, v]) => { if (v) sp.set(k, v as string); });
    return `/purchases?${sp.toString()}`;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-foreground">Purchases</h1>
          <p className="text-muted-foreground text-xs">{count ?? 0} purchase bills</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link prefetch={false} href="/purchases/returns" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-center text-foreground">Returns</Link>
          <Link prefetch={false} href="/purchases/orders" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-center text-foreground">Purchase Orders</Link>
          <Link prefetch={false} href="/purchases/add" className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium text-center">+ Direct Purchase</Link>
        </div>
      </div>

      <AutoFilters
        fields={[
          { name: "q", type: "search", placeholder: "Search bill number..." },
          {
            name: "supplier", type: "select", placeholder: "All suppliers",
            options: (suppliers ?? []).map((s) => ({ value: s.id, label: s.name })),
          },
          {
            name: "status", type: "select", placeholder: "All payments",
            options: [{ value: "due", label: "Has dues" }, { value: "paid", label: "Fully paid" }],
          },
          { name: "from", type: "date", placeholder: "From date" },
          { name: "to", type: "date", placeholder: "To date" },
        ]}
      />

      <PurchasesTable invoices={(invoices ?? []) as any} />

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