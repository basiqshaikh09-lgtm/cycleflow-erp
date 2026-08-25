import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import SalesTable from "./sales-table";

const PAGE_SIZE = 20;

export default async function SalesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Sales")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Sales.</p></div>;
  }

  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? "1"));
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const { data: invoices, count } = await supabase
    .from("sales_invoices")
    .select("*, customers(name)", { count: "exact" })
    .eq("organization_id", org.id)
    .eq("type", "invoice")
    .order("created_at", { ascending: false })
    .range(from, to);

  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-foreground">Sales</h1>
          <p className="text-muted-foreground text-xs">{count ?? 0} total invoices</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/sales/dues" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-center text-foreground">
            Dues
          </Link>
          <Link href="/sales/quotations" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-center text-foreground">
            Quotations
          </Link>
          <Link href="/sales/returns" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-center text-foreground">
            Returns
          </Link>
          <Link href="/sales/pos" className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium text-center">
            + New Sale
          </Link>
        </div>
      </div>

      <SalesTable invoices={invoices ?? []} />

      {totalPages > 1 && (
        <div className="flex justify-center gap-2">
          {page > 1 && <Link href={`/sales?page=${page - 1}`} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Previous</Link>}
          <span className="px-3 py-1.5 text-xs text-muted-foreground">Page {page} of {totalPages}</span>
          {page < totalPages && <Link href={`/sales?page=${page + 1}`} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Next</Link>}
        </div>
      )}
    </div>
  );
}