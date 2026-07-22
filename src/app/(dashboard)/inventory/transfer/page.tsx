"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { recordStockMovement } from "@/services/stock-ledger.service";

interface Product {
  id: string;
  name: string;
  sku: string;
}

interface Warehouse {
  id: string;
  name: string;
}

export default function StockTransferPage() {
  const router = useRouter();
  const supabase = createClient();
  const [orgId, setOrgId] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function loadData() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: org } = await supabase.from("organizations").select("id").eq("owner_id", user.id).maybeSingle();
      if (!org) return;
      setOrgId(org.id);

      const { data: productData } = await supabase
        .from("products")
        .select("id, name, sku")
        .eq("organization_id", org.id)
        .order("name");
      setProducts(productData ?? []);

      const { data: warehouseData } = await supabase
        .from("warehouses")
        .select("id, name")
        .eq("organization_id", org.id)
        .order("name");
      setWarehouses(warehouseData ?? []);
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

    if (fromWarehouseId === toWarehouseId) {
      toast.error("Source and destination warehouses must be different.");
      return;
    }

    if (!orgId) return;

    setLoading(true);
    try {
      await recordStockMovement(supabase, {
        organizationId: orgId,
        productId,
        warehouseId: fromWarehouseId,
        type: "transfer_out",
        quantity: -Math.abs(quantity),
        notes,
      });

      await recordStockMovement(supabase, {
        organizationId: orgId,
        productId,
        warehouseId: toWarehouseId,
        type: "transfer_in",
        quantity: Math.abs(quantity),
        notes,
      });

      toast.success("Stock transferred.");
      router.push("/inventory/stock-ledger");
      router.refresh();
    } catch (err: any) {
      toast.error(err.message ?? "Failed to transfer stock.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Transfer Stock</h1>
        <p className="text-slate-500">Move stock between warehouses.</p>
      </div>

      {warehouses.length < 2 ? (
        <div className="bg-amber-50 text-amber-700 rounded-xl p-4 text-sm">
          You need at least 2 warehouses to transfer stock. Add another warehouse first.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="bg-white rounded-2xl border p-8 space-y-4">
          <select name="product_id" required className="w-full border rounded-lg p-3">
            <option value="">Select product</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-4">
            <select name="from_warehouse" required className="border rounded-lg p-3">
              <option value="">From warehouse</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
            <select name="to_warehouse" required className="border rounded-lg p-3">
              <option value="">To warehouse</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </div>

          <input name="quantity" type="number" min="1" placeholder="Quantity" required className="w-full border rounded-lg p-3" />
          <textarea name="notes" placeholder="Notes (optional)" className="w-full border rounded-lg p-3" />

          <button type="submit" disabled={loading} className="w-full bg-black text-white rounded-lg p-3 font-medium">
            {loading ? "Transferring..." : "Transfer Stock"}
          </button>
        </form>
      )}
    </div>
  );
}