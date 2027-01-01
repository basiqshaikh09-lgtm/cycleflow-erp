"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { fetchAll } from "@/lib/fetch-all";
import { getOrCreateDefaultWarehouse } from "@/services/warehouse.service";
import { recordStockMovement } from "@/services/stock-ledger.service";
import { getMyActiveOrgId } from "@/lib/get-active-org-client";

import { getFriendlyErrorMessage } from "@/lib/friendly-error";
export default function AdjustStockPage() {
  const router = useRouter();
  const supabase = createClient();
  const [orgId, setOrgId] = useState<string | null>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function loadProducts() {
      const id = await getMyActiveOrgId(supabase);
      if (!id) return;
      setOrgId(id);
      try {
        setProducts(await fetchAll<any>((from, to) => supabase.from("products").select("id, name, sku, stock").eq("organization_id", id).order("name").order("id").range(from, to)));
      } catch {
        toast.error("Could not load the full list. Please refresh the page.");
      }
    }
    loadProducts();
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const form = new FormData(e.currentTarget);
    const productId = form.get("product_id") as string;
    const type = form.get("type") as string;
    const rawQuantity = Number(form.get("quantity"));
    const notes = form.get("notes") as string;

    const quantity = type === "damaged" || type === "lost" ? -Math.abs(rawQuantity) : Math.abs(rawQuantity);

    if (!orgId) {
      toast.error("No organization found.");
      setLoading(false);
      return;
    }

    try {
      const warehouse = await getOrCreateDefaultWarehouse(supabase, orgId);
      await recordStockMovement(supabase, { organizationId: orgId, productId, warehouseId: warehouse.id, type, quantity, notes });
      toast.success("Stock adjustment recorded.");
      router.push("/inventory/stock-ledger");
      router.refresh();
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Adjust Stock</h1>
        <p className="text-muted-foreground text-xs">Correct stock levels for damage, loss, or manual counts</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-3">
        <select name="product_id" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs">
          <option value="">Select a product</option>
          {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku}) — current stock: {p.stock}</option>)}
        </select>
        <select name="type" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs">
          <option value="damaged">Damaged</option>
          <option value="lost">Lost</option>
          <option value="found">Found</option>
          <option value="correction">Correction (add)</option>
        </select>
        <input name="quantity" type="number" min="1" placeholder="Quantity" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <textarea name="notes" placeholder="Reason / notes" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Saving..." : "Record Adjustment"}
        </button>
      </form>
    </div>
  );
}