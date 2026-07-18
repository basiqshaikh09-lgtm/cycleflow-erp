"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getOrCreateDefaultWarehouse } from "@/services/warehouse.service";
import { recordStockMovement } from "@/services/stock-ledger.service";

export default function AdjustStockPage() {
  const router = useRouter();
  const supabase = createClient();
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function loadProducts() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data: org } = await supabase
        .from("organizations")
        .select("id")
        .eq("owner_id", user.id)
        .maybeSingle();
      if (!org) return;

      const { data } = await supabase
        .from("products")
        .select("id, name, sku, stock")
        .eq("organization_id", org.id)
        .order("name");

      setProducts(data ?? []);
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

    const quantity =
      type === "damaged" || type === "lost"
        ? -Math.abs(rawQuantity)
        : Math.abs(rawQuantity);

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      return;
    }

    const { data: org } = await supabase
      .from("organizations")
      .select("id")
      .eq("owner_id", user.id)
      .maybeSingle();
    if (!org) {
      setLoading(false);
      return;
    }

    try {
      const warehouse = await getOrCreateDefaultWarehouse(supabase, org.id);

      await recordStockMovement(supabase, {
        organizationId: org.id,
        productId,
        warehouseId: warehouse.id,
        type,
        quantity,
        notes,
      });

      toast.success("Stock adjustment recorded.");
      router.push("/inventory/stock-ledger");
      router.refresh();
    } catch (err: any) {
      toast.error(err.message ?? "Failed to record adjustment.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Adjust Stock</h1>
        <p className="text-slate-500">
          Correct stock levels for damage, loss, or manual counts.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border p-8 space-y-4">
        <select name="product_id" required className="w-full border rounded-lg p-3">
          <option value="">Select a product</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.sku}) — current stock: {p.stock}
            </option>
          ))}
        </select>

        <select name="type" required className="w-full border rounded-lg p-3">
          <option value="damaged">Damaged</option>
          <option value="lost">Lost</option>
          <option value="found">Found</option>
          <option value="correction">Correction (add)</option>
        </select>

        <input
          name="quantity"
          type="number"
          min="1"
          placeholder="Quantity"
          required
          className="w-full border rounded-lg p-3"
        />

        <textarea
          name="notes"
          placeholder="Reason / notes"
          className="w-full border rounded-lg p-3"
        />

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-black text-white rounded-lg p-3 font-medium"
        >
          {loading ? "Saving..." : "Record Adjustment"}
        </button>
      </form>
    </div>
  );
}