import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import CustomersTable from "./customers-table";

import { toPage } from "@/lib/page-number";
const PAGE_SIZE = 20;
const SORTABLE_COLUMNS = ["name", "loyalty_points", "pending_amount"];

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; sort?: string; dir?: string }>;
}) {
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Customers")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Customers.</p></div>;
  }

  const params = await searchParams;
  const page = toPage(params.page);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const sortColumn = SORTABLE_COLUMNS.includes(params.sort ?? "") ? params.sort! : "created_at";
  const sortAscending = params.dir === "asc";

  const { data: customers, count } = await supabase
    .from("customers")
    .select("*", { count: "exact" })
    .eq("organization_id", org.id)
    .order(sortColumn, { ascending: sortAscending }).order("id")
    .range(from, to);

  const pageLink = (p: number) => {
    const sp = new URLSearchParams({ page: String(p) });
    if (params.sort) sp.set("sort", params.sort); // the chosen order stays on the next page
    if (params.dir) sp.set("dir", params.dir);
    return `/customers?${sp.toString()}`;
  };
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const isAdmin = role === "owner" || role === "admin";

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-foreground">Customers</h1>
          <p className="text-muted-foreground text-xs">{count ?? 0} total customers</p>
        </div>
        <div className="flex gap-2">
          <Link prefetch={false} href="/crm/loyalty" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-center text-foreground">
            Loyalty Tiers
          </Link>
          <Link prefetch={false} href="/customers/add" className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium text-center">
            + Add Customer
          </Link>
        </div>
      </div>

      <CustomersTable
        customers={customers ?? []}
        isAdmin={isAdmin}
        currentSort={sortColumn}
        currentDir={sortAscending ? "asc" : "desc"}
      />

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