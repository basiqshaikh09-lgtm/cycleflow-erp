import { getCurrentOrg } from "@/lib/get-current-org";

export default async function CategoriesPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: products } = await supabase
    .from("products")
    .select("category")
    .eq("organization_id", org.id);

  const categoryCounts: Record<string, number> = {};
  for (const p of products ?? []) {
    categoryCounts[p.category] = (categoryCounts[p.category] ?? 0) + 1;
  }
  const categories = Object.entries(categoryCounts).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Categories</h1>
        <p className="text-slate-500">Product categories in your catalog.</p>
      </div>

      <div className="rounded-2xl border bg-white overflow-hidden">
        {categories.length === 0 ? (
          <p className="text-slate-600 p-8">No products yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th className="p-4">Category</th>
                <th className="p-4">Products</th>
              </tr>
            </thead>
            <tbody>
              {categories.map(([category, count]) => (
                <tr key={category} className="border-t">
                  <td className="p-4 font-medium capitalize">
                    {category.replace(/_/g, " ")}
                  </td>
                  <td className="p-4">{count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}