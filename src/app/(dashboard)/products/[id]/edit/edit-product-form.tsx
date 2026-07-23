"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

export default function EditProductForm({ product }: { product: any }) {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const form = new FormData(e.currentTarget);

    const { error } = await supabase
      .from("products")
      .update({
        name: form.get("name") as string,
        sku: form.get("sku") as string,
        barcode: (form.get("barcode") as string) || null,
        category: form.get("category") as string,
        brand: (form.get("brand") as string) || null,
        hsn: (form.get("hsn") as string) || null,
        bin_location: (form.get("bin_location") as string) || null,
        purchase_price: Number(form.get("purchase_price")),
        selling_price: Number(form.get("selling_price")),
        dealer_price: form.get("dealer_price") ? Number(form.get("dealer_price")) : null,
        mrp: form.get("mrp") ? Number(form.get("mrp")) : null,
        min_stock: Number(form.get("min_stock")) || 0,
      })
      .eq("id", product.id);

    setLoading(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Product updated.");
    router.push("/products");
    router.refresh();
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Edit Product</h1>
        <p className="text-slate-500">
          Note: stock is managed via Inventory adjustments/transfers, not editable here.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border p-8 space-y-4">
        <input name="name" defaultValue={product.name} placeholder="Product Name" required className="w-full border rounded-lg p-3" />
        <input name="sku" defaultValue={product.sku} placeholder="SKU" required className="w-full border rounded-lg p-3" />
        <input name="barcode" defaultValue={product.barcode ?? ""} placeholder="Barcode (optional)" className="w-full border rounded-lg p-3" />

        <select name="category" defaultValue={product.category} required className="w-full border rounded-lg p-3">
          <option value="cycle">Cycle</option>
          <option value="accessory">Accessory</option>
          <option value="spare_part">Spare Part</option>
          <option value="service_item">Service Item</option>
        </select>

        <input name="brand" defaultValue={product.brand ?? ""} placeholder="Brand (optional)" className="w-full border rounded-lg p-3" />
        <input name="hsn" defaultValue={product.hsn ?? ""} placeholder="HSN Code (optional)" className="w-full border rounded-lg p-3" />
        <input name="bin_location" defaultValue={product.bin_location ?? ""} placeholder="Bin / Rack Location (optional)" className="w-full border rounded-lg p-3" />

        <div className="grid grid-cols-2 gap-4">
          <input name="purchase_price" type="number" step="0.01" defaultValue={product.purchase_price} placeholder="Purchase Price" required className="border rounded-lg p-3" />
          <input name="selling_price" type="number" step="0.01" defaultValue={product.selling_price} placeholder="Selling Price" required className="border rounded-lg p-3" />
        </div>

        <input name="dealer_price" type="number" step="0.01" defaultValue={product.dealer_price ?? ""} placeholder="Dealer Price (optional)" className="w-full border rounded-lg p-3" />
        <input name="mrp" type="number" step="0.01" defaultValue={product.mrp ?? ""} placeholder="MRP (optional)" className="w-full border rounded-lg p-3" />
        <input name="min_stock" type="number" defaultValue={product.min_stock} placeholder="Minimum Stock" className="w-full border rounded-lg p-3" />

        <button type="submit" disabled={loading} className="w-full bg-black text-white rounded-lg p-3 font-medium">
          {loading ? "Saving..." : "Save Changes"}
        </button>
      </form>
    </div>
  );
}