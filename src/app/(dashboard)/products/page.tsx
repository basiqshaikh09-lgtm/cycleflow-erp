import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import ExportButton from "./export-button";
import ProductsTable from "./products-table";

const PAGE_SIZE = 20;
const SORTABLE_COLUMNS = ["name", "sku", "selling_price", "stock"];

function categoryLabel(value: string) {
  const text = value.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; sort?: string; dir?: string; category?: string; noPrice?: string }>;
}) {
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Products")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Products.</p></div>;
  }

  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? "1"));
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const sortColumn = SORTABLE_COLUMNS.includes(params.sort ?? "") ? params.sort! : "created_at";
  const sortAscending = params.dir === "asc";

  const { data: categoryRows } = await supabase.rpc("get_product_categories", { p_organization_id: org.id });
  const categories: string[] = (categoryRows ?? []).map((c: any) => c.category);
  if (params.category && !categories.includes(params.category)) categories.push(params.category);

  let query = supabase
    .from("products")
    .select("*", { count: "exact" })
    .eq("organization_id", org.id);

  if (params.category) query = query.eq("category", params.category);
  if (params.noPrice === "true") query = query.eq("selling_price", 0);

  const { data: products, count } = await query
    .order(sortColumn, { ascending: sortAscending })
    .range(from, to);

  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const isAdmin = role === "owner" || role === "admin";

  function buildLink(overrides: Record<string, string | undefined>) {
    const p = new URLSearchParams();
    const merged = { ...params, ...overrides };
    Object.entries(merged).forEach(([k, v]) => { if (v) p.set(k, v); });
    return `/products?${p.toString()}`;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-foreground">Products</h1>
          <p className="text-muted-foreground text-xs">{count ?? 0} total products</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ExportButton products={products ?? []} />
          <Link href="/products/import" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-center text-foreground">
            Import CSV
          </Link>
          <Link href="/products/add" className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium text-center">
            + Add Product
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <form action="/products" method="get" className="flex gap-2">
          <select name="category" defaultValue={params.category ?? ""} className="border border-border bg-background text-foreground rounded-md p-1.5 text-xs">
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>{categoryLabel(c)}</option>
            ))}
          </select>
          <button type="submit" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-foreground">
            Filter
          </button>
        </form>
        <Link
          href={buildLink({ noPrice: params.noPrice === "true" ? undefined : "true", page: undefined })}
          className={`text-xs rounded-md px-3 py-1.5 border ${params.noPrice === "true" ? "bg-brand text-brand-foreground border-brand" : "border-border text-foreground"}`}
        >
          Missing Selling Price
        </Link>
        {(params.category || params.noPrice) && (
          <Link href="/products" className="text-xs text-muted-foreground underline">Clear filters</Link>
        )}
      </div>

      <ProductsTable
        products={products ?? []}
        isAdmin={isAdmin}
        currentSort={sortColumn}
        currentDir={sortAscending ? "asc" : "desc"}
        organizationId={org.id}
      />

      {totalPages > 1 && (
        <div className="flex justify-center gap-2">
          {page > 1 && (
            <Link href={buildLink({ page: String(page - 1) })} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">
              Previous
            </Link>
          )}
          <span className="px-3 py-1.5 text-xs text-muted-foreground">Page {page} of {totalPages}</span>
          {page < totalPages && (
            <Link href={buildLink({ page: String(page + 1) })} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">
              Next
            </Link>
          )}
        </div>
      )}
    </div>
  );
}