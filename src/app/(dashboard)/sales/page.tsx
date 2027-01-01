import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import SalesTable from "./sales-table";
import { canEditBills } from "@/lib/edit-bill";
import { returnState } from "@/lib/returns";
import AutoFilters from "@/components/auto-filters";

import { toPage } from "@/lib/page-number";
const PAGE_SIZE = 20;

export default async function SalesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; status?: string; from?: string; to?: string }>;
}) {
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Sales")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Sales.</p></div>;
  }

  const params = await searchParams;
  const page = toPage(params.page);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;
  const q = (params.q ?? "").trim();

  const list = (columns: string) => {
    let query = supabase
      .from("sales_invoices")
      .select(columns, { count: "exact" })
      .eq("organization_id", org.id)
      .eq("type", "invoice");

    if (q) query = query.ilike("invoice_number", `%${q}%`);
    if (params.status === "due") query = query.gt("amount_due", 0);
    if (params.status === "paid") query = query.eq("amount_due", 0);
    if (params.from) query = query.gte("created_at", `${params.from}T00:00:00+05:30`);
    if (params.to) query = query.lte("created_at", `${params.to}T23:59:59.999+05:30`);

    return query.order("created_at", { ascending: false }).order("id").range(from, to);
  };

  // The quantities sold and returned come along, for the "Returned" mark. If that ever fails, the list still shows.
  let { data: invoices, count, error } = await list("*, customers(name), sales_invoice_items(quantity), credit_notes(credit_note_items(quantity))");
  if (error) ({ data: invoices, count } = await list("*, customers(name)"));

  const rows = (invoices ?? []).map(({ sales_invoice_items: sold, credit_notes: notes, ...inv }: any) => ({
    ...inv,
    returned: returnState(sold ?? [], (notes ?? []).flatMap((n: any) => n.credit_note_items ?? [])),
  }));

  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));

  const canExport = ["owner", "admin", "manager"].includes(role);
  const exportParams = new URLSearchParams();
  (["q", "status", "from", "to"] as const).forEach((k) => { const v = params[k]; if (v) exportParams.set(k, v); });
  const exportHref = `/api/sales/export${exportParams.toString() ? `?${exportParams.toString()}` : ""}`;

  function pageLink(p: number) {
    const sp = new URLSearchParams();
    Object.entries({ ...params, page: String(p) }).forEach(([k, v]) => { if (v) sp.set(k, v as string); });
    return `/sales?${sp.toString()}`;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-foreground">Sales</h1>
          <p className="text-muted-foreground text-xs">{count ?? 0} invoices</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canExport && (
            <a href={exportHref} className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-center text-foreground" title="Download the sales shown below (with the same filters) as an Excel file">
              Export Excel
            </a>
          )}
          <Link prefetch={false} href="/sales/dues" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-center text-foreground">Dues</Link>
          <Link prefetch={false} href="/sales/quotations" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-center text-foreground">Quotations</Link>
          <Link prefetch={false} href="/sales/offline" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-center text-foreground">Offline bills</Link>
          <Link prefetch={false} href="/sales/returns" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-center text-foreground">Returns</Link>
          <Link prefetch={false} href="/sales/pos" className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium text-center">+ New Sale</Link>
        </div>
      </div>

      <AutoFilters
        fields={[
          { name: "q", type: "search", placeholder: "Search invoice number..." },
          {
            name: "status", type: "select", placeholder: "All payments",
            options: [{ value: "due", label: "Has dues" }, { value: "paid", label: "Fully paid" }],
          },
          { name: "from", type: "date", placeholder: "From date" },
          { name: "to", type: "date", placeholder: "To date" },
        ]}
      />

      <SalesTable invoices={rows} canEdit={canEditBills(role)} />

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