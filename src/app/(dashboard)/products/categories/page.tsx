import { getCurrentOrg } from "@/lib/get-current-org";
import { fetchAll } from "@/lib/fetch-all";

export default async function CategoriesPage() {
  const { supabase, org } = await getCurrentOrg();

  const products = await fetchAll<{ id: string; category: string }>((from, to) =>
    supabase.from("products").select("id, category").eq("organization_id", org.id).order("id").range(from, to)
  );

  const categoryCounts: Record<string, number> = {};
  for (const p of products) categoryCounts[p.category] = (categoryCounts[p.category] ?? 0) + 1;
  const categories = Object.entries(categoryCounts).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">Categories</h1>
        <p className="text-muted-foreground text-xs">Product categories in your catalog</p>
      </div>

      <div className="rounded-lg border border-border bg-card">
        {categories.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">No products yet.</p>
        ) : (
          <table className="w-full text-xs">
            <thead className="bg-muted text-left">
              <tr><th className="px-3 py-2 text-foreground font-medium">Category</th><th className="px-3 py-2 text-foreground font-medium">Products</th></tr>
            </thead>
            <tbody>
              {categories.map(([category, count]) => (
                <tr key={category} className="border-t border-border">
                  <td className="px-3 py-1.5 font-medium capitalize text-foreground">{category.replace(/_/g, " ")}</td>
                  <td className="px-3 py-1.5 text-muted-foreground">{count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}