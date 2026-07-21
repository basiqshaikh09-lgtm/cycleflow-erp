import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import ProductRowActions from "./product-row-actions";
import ExportButton from "./export-button";

export default async function ProductsPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: products } = await supabase
    .from("products")
    .select("*")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Products</h1>
          <p className="text-slate-500 text-sm md:text-base">
            Manage all products in your organization.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <ExportButton products={products ?? []} />
          <Link
            href="/products/import"
            className="border rounded-lg px-4 py-2 text-sm font-medium text-center"
          >
            Import CSV
          </Link>
          <Link
            href="/products/add"
            className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium text-center"
          >
            + Add Product
          </Link>
        </div>
      </div>

      <div className="rounded-2xl border bg-white">
        {!products || products.length === 0 ? (
          <p className="text-slate-600 p-8">
            No products yet. Click "Add Product" to create your first one.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left">
                <tr>
                  <th className="p-4 whitespace-nowrap">Name</th>
                  <th className="p-4 whitespace-nowrap">SKU</th>
                  <th className="p-4 whitespace-nowrap">Category</th>
                  <th className="p-4 whitespace-nowrap">Purchase Price</th>
                  <th className="p-4 whitespace-nowrap">Selling Price</th>
                  <th className="p-4 whitespace-nowrap">Stock</th>
                  <th className="p-4"></th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id} className="border-t">
                    <td className="p-4 font-medium whitespace-nowrap">{p.name}</td>
                    <td className="p-4 whitespace-nowrap">{p.sku}</td>
                    <td className="p-4 capitalize whitespace-nowrap">{p.category}</td>
                    <td className="p-4 whitespace-nowrap">₹{p.purchase_price}</td>
                    <td className="p-4 whitespace-nowrap">₹{p.selling_price}</td>
                    <td className="p-4 whitespace-nowrap">
                      <span
                        className={
                          p.stock <= p.min_stock ? "text-red-600 font-medium" : ""
                        }
                      >
                        {p.stock}
                      </span>
                    </td>
                    <td className="p-4">
                      <ProductRowActions productId={p.id} productName={p.name} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}