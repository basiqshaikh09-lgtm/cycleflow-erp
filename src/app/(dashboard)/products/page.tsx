import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess, canManageCatalogue } from "@/lib/permissions";
import ExportButton from "./export-button";
import ProductsTable from "./products-table";
import AutoFilters from "@/components/auto-filters";

import { toPage } from "@/lib/page-number";
const PAGE_SIZE = 20;
const SORTABLE_COLUMNS = ["name", "sku", "selling_price", "stock"];

function categoryLabel(value: string) {
  const text = value.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; sort?: string; dir?: string; category?: string; noPrice?: string; q?: string }>;
}) {
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Products")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Products.</p></div>;
  }

  const params = await searchParams;
  const page = toPage(params.page);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const sortColumn = SORTABLE_COLUMNS.includes(params.sort ?? "") ? params.sort! : "created_at";
  const sortAscending = params.dir === "asc";
  const q = (params.q ?? "").replace(/[,()%*\\]/g, " ").trim();

  const { data: categoryRows } = await supabase.rpc("get_product_categories", { p_organization_id: org.id });
  const categories: string[] = (categoryRows ?? []).map((c: any) => c.category);
  if (params.category && !categories.includes(params.category)) categories.push(params.category);

  let query = supabase
    .from("products")
    .select("*", { count: "exact" })
    .eq("organization_id", org.id);

  if (q) query = query.or(`name.ilike.%${q}%,sku.ilike.%${q}%,barcode.ilike.%${q}%`);
  if (params.category) query = query.eq("category", params.category);
  if (params.noPrice === "true") query = query.eq("selling_price", 0);

  const { data: products, count } = await query
    .order(sortColumn, { ascending: sortAscending }).order("id")
    .range(from, to);

  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const isAdmin = role === "owner" || role === "admin";
  const canManage = canManageCatalogue(role);
  // employees never receive the cost price, not even hidden in the page
  const rows = canManage ? products ?? [] : (products ?? []).map((p) => ({ ...p, purchase_price: null, dealer_price: null }));

  function pageLink(p: number) {
    const sp = new URLSearchParams();
    Object.entries({ ...params, page: String(p) }).forEach(([k, v]) => { if (v) sp.set(k, v as string); });
    return `/products?${sp.toString()}`;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-foreground">Products</h1>
          <p className="text-muted-foreground text-xs">{count ?? 0} products</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canManage && <ExportButton organizationId={org.id} />}
          {canManage && (
            <Link prefetch={false} href="/products/import" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-center text-foreground">
              Import CSV
            </Link>
          )}
          <Link prefetch={false} href="/products/labels" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-center text-foreground">
            Barcode labels
          </Link>
          {(canManage || role === "staff") && (
            <Link prefetch={false} href="/products/add" className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium text-center">
              + Add Product
            </Link>
          )}
        </div>
      </div>

      <AutoFilters
        fields={[
          { name: "q", type: "search", placeholder: "Search name, SKU or barcode..." },
          {
            name: "category", type: "select", placeholder: "All categories",
            options: categories.map((c) => ({ value: c, label: categoryLabel(c) })),
          },
          {
            name: "noPrice", type: "select", placeholder: "All prices",
            options: [{ value: "true", label: "Missing selling price" }],
          },
        ]}
      />

      <ProductsTable
        products={rows}
        isAdmin={isAdmin}
        canManage={canManage}
        currentSort={sortColumn}
        currentDir={sortAscending ? "asc" : "desc"}
        organizationId={org.id}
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
