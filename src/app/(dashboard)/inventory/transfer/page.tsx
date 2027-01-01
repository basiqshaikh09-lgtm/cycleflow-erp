"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { fetchAll } from "@/lib/fetch-all";
import { getMyActiveOrgId } from "@/lib/get-active-org-client";

import { getFriendlyErrorMessage } from "@/lib/friendly-error";
interface Product { id: string; name: string; sku: string; }
interface Warehouse { id: string; name: string; }

export default function StockTransferPage() {
  const router = useRouter();
  const supabase = createClient();
  const [orgId, setOrgId] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function loadData() {
      const id = await getMyActiveOrgId(supabase);
      if (!id) return;
      setOrgId(id);

      // both lists at the same time
      supabase.from("warehouses").select("id, name").eq("organization_id", id).order("name").then(({ data }) => setWarehouses(data ?? []));
      try {
        setProducts(await fetchAll<Product>((from, to) => supabase.from("products").select("id, name, sku").eq("organization_id", id).order("name").order("id").range(from, to)));
      } catch {
        toast.error("Could not load the full list. Please refresh the page.");
      }
    }
    loadData();
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const productId = form.get("product_id") as string;
    const fromWarehouseId = form.get("from_warehouse") as string;
    const toWarehouseId = form.get("to_warehouse") as string;
    const quantity = Number(form.get("quantity"));
    const notes = form.get("notes") as string;

    if (fromWarehouseId === toWarehouseId) { toast.error("Source and destination warehouses must be different."); return; }
    if (!orgId) {
      toast.error("No organization found.");
      return;
    }

    setLoading(true);
    try {
      // out of one and into the other in the same step, so nothing can get lost in between
      const { error } = await supabase.rpc("transfer_stock", {
        p_organization_id: orgId, p_product_id: productId, p_from_warehouse: fromWarehouseId, p_to_warehouse: toWarehouseId,
        p_quantity: Math.abs(Math.round(quantity)), p_notes: notes?.trim() || null,
      });
      if (error) throw error;
      toast.success("Stock transferred.");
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
        <h1 className="text-xl font-bold text-foreground">Transfer Stock</h1>
        <p className="text-muted-foreground text-xs">Move stock between warehouses</p>
      </div>

      {warehouses.length < 2 ? (
        <div className="bg-amber-50 text-amber-700 rounded-lg p-3 text-xs">You need at least 2 warehouses to transfer stock. Add another warehouse first.</div>
      ) : (
        <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-3">
          <select name="product_id" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs">
            <option value="">Select product</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select name="from_warehouse" required className="border border-border bg-background text-foreground rounded-md p-2 text-xs">
              <option value="">From warehouse</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
            <select name="to_warehouse" required className="border border-border bg-background text-foreground rounded-md p-2 text-xs">
              <option value="">To warehouse</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
          <input name="quantity" type="number" min="1" placeholder="Quantity" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          <textarea name="notes" placeholder="Notes (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
            {loading ? "Transferring..." : "Transfer Stock"}
          </button>
        </form>
      )}
    </div>
  );
}