import { getCurrentOrg } from "@/lib/get-current-org";
import { fetchAll } from "@/lib/fetch-all";

export default async function BrandsPage() {
  const { supabase, org } = await getCurrentOrg();

  const products = await fetchAll<{ id: string; brand: string | null }>((from, to) =>
    supabase.from("products").select("id, brand").eq("organization_id", org.id).not("brand", "is", null).order("id").range(from, to)
  );

  const brandCounts: Record<string, number> = {};
  for (const p of products) {
    if (!p.brand) continue;
    brandCounts[p.brand] = (brandCounts[p.brand] ?? 0) + 1;
  }
  const brands = Object.entries(brandCounts).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">Brands</h1>
        <p className="text-muted-foreground text-xs">Brands used across your product catalog</p>
      </div>

      <div className="rounded-lg border border-border bg-card">
        {brands.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">No brands yet. Add a brand when creating a product.</p>
        ) : (
          <table className="w-full text-xs">
            <thead className="bg-muted text-left">
              <tr><th className="px-3 py-2 text-foreground font-medium">Brand</th><th className="px-3 py-2 text-foreground font-medium">Products</th></tr>
            </thead>
            <tbody>
              {brands.map(([brand, count]) => (
                <tr key={brand} className="border-t border-border">
                  <td className="px-3 py-1.5 font-medium text-foreground">{brand}</td>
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