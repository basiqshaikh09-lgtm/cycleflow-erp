import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import ProductRowActions from "./product-row-actions";

export default async function ProductsPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: products } = await supabase
    .from("products")
    .select("*")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Products</h1>
          <p className="text-slate-500">
            Manage all products in your organization.
          </p>
        </div>

        <Link
          href="/products/add"
          className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium"
        >
          + Add Product
        </Link>
      </div>

      <div className="rounded-2xl border bg-white overflow-hidden">
        {!products || products.length === 0 ? (
          <p className="text-slate-600 p-8">
            No products yet. Click "Add Product" to create your first one.
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th className="p-4">Name</th>
                <th className="p-4">SKU</th>
                <th className="p-4">Category</th>
                <th className="p-4">Purchase Price</th>
                <th className="p-4">Selling Price</th>
                <th className="p-4">Stock</th>
                <th className="p-4"></th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className="border-t">
                  <td className="p-4 font-medium">{p.name}</td>
                  <td className="p-4">{p.sku}</td>
                  <td className="p-4 capitalize">{p.category}</td>
                  <td className="p-4">₹{p.purchase_price}</td>
                  <td className="p-4">₹{p.selling_price}</td>
                  <td className="p-4">
                    <span
                      className={
                        p.stock <= p.min_stock
                          ? "text-red-600 font-medium"
                          : ""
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
        )}
      </div>
    </div>
  );
}