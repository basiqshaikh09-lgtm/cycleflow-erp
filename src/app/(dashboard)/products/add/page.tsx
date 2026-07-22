"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createProduct } from "@/services/product.service";
import { getOrCreateDefaultWarehouse } from "@/services/warehouse.service";
import { recordStockMovement } from "@/services/stock-ledger.service";

export default function AddProductPage() {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const form = new FormData(e.currentTarget);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      toast.error("Please login first.");
      setLoading(false);
      return;
    }

    const { data: org } = await supabase.from("organizations").select("id").eq("owner_id", user.id).maybeSingle();
    if (!org) {
      toast.error("No organization found.");
      setLoading(false);
      return;
    }

    const openingStock = Number(form.get("stock")) || 0;

    const { data: newProduct, error } = await createProduct({
      organization_id: org.id,
      name: form.get("name") as string,
      sku: form.get("sku") as string,
      barcode: (form.get("barcode") as string) || undefined,
      category: form.get("category") as string,
      brand: (form.get("brand") as string) || undefined,
      hsn: (form.get("hsn") as string) || undefined,
      bin_location: (form.get("bin_location") as string) || undefined,
      purchase_price: Number(form.get("purchase_price")),
      selling_price: Number(form.get("selling_price")),
      dealer_price: form.get("dealer_price") ? Number(form.get("dealer_price")) : undefined,
      mrp: form.get("mrp") ? Number(form.get("mrp")) : undefined,
      stock: 0,
      min_stock: Number(form.get("min_stock")) || 0,
    });

    if (error || !newProduct) {
      toast.error(error?.message ?? "Failed to create product.");
      setLoading(false);
      return;
    }

    if (openingStock > 0) {
      const warehouse = await getOrCreateDefaultWarehouse(supabase, org.id);
      await recordStockMovement(supabase, {
        organizationId: org.id,
        productId: newProduct.id,
        warehouseId: warehouse.id,
        type: "opening",
        quantity: openingStock,
        notes: "Opening stock on product creation",
      });
    }

    setLoading(false);
    toast.success("Product created successfully.");
    router.push("/products");
    router.refresh();
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Add Product</h1>
        <p className="text-slate-500">Create a new product for your catalog.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border p-8 space-y-4">
        <input name="name" placeholder="Product Name" required className="w-full border rounded-lg p-3" />
        <input name="sku" placeholder="SKU" required className="w-full border rounded-lg p-3" />
        <input name="barcode" placeholder="Barcode (optional)" className="w-full border rounded-lg p-3" />

        <select name="category" required className="w-full border rounded-lg p-3">
          <option value="cycle">Cycle</option>
          <option value="accessory">Accessory</option>
          <option value="spare_part">Spare Part</option>
          <option value="service_item">Service Item</option>
        </select>

        <input name="brand" placeholder="Brand (optional)" className="w-full border rounded-lg p-3" />
        <input name="hsn" placeholder="HSN Code (optional)" className="w-full border rounded-lg p-3" />
        <input name="bin_location" placeholder="Bin / Rack Location (optional, e.g. Rack 3B)" className="w-full border rounded-lg p-3" />

        <div className="grid grid-cols-2 gap-4">
          <input name="purchase_price" type="number" step="0.01" placeholder="Purchase Price" required className="border rounded-lg p-3" />
          <input name="selling_price" type="number" step="0.01" placeholder="Selling Price (Retail)" required className="border rounded-lg p-3" />
        </div>

        <input name="dealer_price" type="number" step="0.01" placeholder="Dealer Price (optional)" className="w-full border rounded-lg p-3" />
        <input name="mrp" type="number" step="0.01" placeholder="MRP (optional)" className="w-full border rounded-lg p-3" />

        <div className="grid grid-cols-2 gap-4">
          <input name="stock" type="number" placeholder="Opening Stock" className="border rounded-lg p-3" />
          <input name="min_stock" type="number" placeholder="Minimum Stock" className="border rounded-lg p-3" />
        </div>

        <button type="submit" disabled={loading} className="w-full bg-black text-white rounded-lg p-3 font-medium">
          {loading ? "Saving..." : "Save Product"}
        </button>
      </form>
    </div>
  );
}