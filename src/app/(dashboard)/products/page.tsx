import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import ExportButton from "./export-button";
import ProductsTable from "./products-table";

const PAGE_SIZE = 20;
const SORTABLE_COLUMNS = ["name", "sku", "selling_price", "stock"];

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; sort?: string; dir?: string }>;
}) {
  const { supabase, org, role } = await getCurrentOrg();
  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? "1"));
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const sortColumn = SORTABLE_COLUMNS.includes(params.sort ?? "") ? params.sort! : "created_at";
  const sortAscending = params.dir === "asc";

  const { data: products, count } = await supabase
    .from("products")
    .select("*", { count: "exact" })
    .eq("organization_id", org.id)
    .order(sortColumn, { ascending: sortAscending })
    .range(from, to);

  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const isAdmin = role === "owner" || role === "admin";

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Products</h1>
          <p className="text-slate-500 text-sm md:text-base">{count ?? 0} total products.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ExportButton products={products ?? []} />
          <Link href="/products/import" className="border rounded-lg px-4 py-2 text-sm font-medium text-center">
            Import CSV
          </Link>
          <Link href="/products/add" className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium text-center">
            + Add Product
          </Link>
        </div>
      </div>

      <ProductsTable
        products={products ?? []}
        isAdmin={isAdmin}
        currentSort={sortColumn}
        currentDir={sortAscending ? "asc" : "desc"}
      />

      {totalPages > 1 && (
        <div className="flex justify-center gap-2">
          {page > 1 && (
            <Link href={`/products?page=${page - 1}`} className="border rounded-lg px-4 py-2 text-sm">
              Previous
            </Link>
          )}
          <span className="px-4 py-2 text-sm text-slate-500">
            Page {page} of {totalPages}
          </span>
          {page < totalPages && (
            <Link href={`/products?page=${page + 1}`} className="border rounded-lg px-4 py-2 text-sm">
              Next
            </Link>
          )}
        </div>
      )}
    </div>
  );
}