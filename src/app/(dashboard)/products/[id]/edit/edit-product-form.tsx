"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

export default function EditProductForm({ product, categories }: { product: any; categories: string[] }) {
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
        category: ((form.get("category") as string) || "").trim().toLowerCase(),
        brand: (form.get("brand") as string) || null,
        hsn: (form.get("hsn") as string) || null,
        bin_location: (form.get("bin_location") as string) || null,
        purchase_price: Number(form.get("purchase_price")),
        selling_price: Number(form.get("selling_price")),
        dealer_price: form.get("dealer_price") ? Number(form.get("dealer_price")) : null,
        mrp: form.get("mrp") ? Number(form.get("mrp")) : null,
        min_stock: Number(form.get("min_stock")) || 0,
        gst_rate: Number(form.get("gst_rate")) || 18,
        price_type: (form.get("price_type") as string) || "exclusive",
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
    <div className="max-w-xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Edit Product</h1>
        <p className="text-muted-foreground text-xs">
          Stock is managed via <Link href="/inventory/adjust" className="text-brand underline">Adjust Stock</Link>, transfers, or the "+" quick-add button on the Products list — not editable here.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-3">
        <input name="name" defaultValue={product.name} placeholder="Product Name" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="sku" defaultValue={product.sku} placeholder="SKU" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="barcode" defaultValue={product.barcode ?? ""} placeholder="Barcode (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />

        <input name="category" list="category-options" defaultValue={product.category} placeholder="Category (pick one or type a new one)" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <datalist id="category-options">
          {categories.map((c) => <option key={c} value={c} />)}
        </datalist>

        <input name="brand" defaultValue={product.brand ?? ""} placeholder="Brand (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="hsn" defaultValue={product.hsn ?? ""} placeholder="HSN Code (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="bin_location" defaultValue={product.bin_location ?? ""} placeholder="Bin / Rack Location (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />

        <select name="gst_rate" defaultValue={product.gst_rate ?? 18} className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs">
          <option value="0">GST 0%</option>
          <option value="5">GST 5%</option>
          <option value="18">GST 18%</option>
          <option value="40">GST 40%</option>
        </select>

        <div className="grid grid-cols-2 gap-2">
          <input name="purchase_price" type="number" step="0.01" defaultValue={product.purchase_price} placeholder="Purchase Price" required className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          <input name="selling_price" type="number" step="0.01" defaultValue={product.selling_price} placeholder="Selling Price" required className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        </div>

        <div>
          <label className="text-xs font-medium block mb-1 text-foreground">The Selling Price above is:</label>
          <div className="flex gap-4">
            <label className="flex items-center gap-1.5 text-xs text-foreground">
              <input type="radio" name="price_type" value="exclusive" defaultChecked={(product.price_type ?? "exclusive") === "exclusive"} /> Exclusive of GST
            </label>
            <label className="flex items-center gap-1.5 text-xs text-foreground">
              <input type="radio" name="price_type" value="inclusive" defaultChecked={product.price_type === "inclusive"} /> Inclusive of GST
            </label>
          </div>
        </div>

        <input name="dealer_price" type="number" step="0.01" defaultValue={product.dealer_price ?? ""} placeholder="Dealer Price (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="mrp" type="number" step="0.01" defaultValue={product.mrp ?? ""} placeholder="MRP (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="min_stock" type="number" defaultValue={product.min_stock} placeholder="Minimum Stock" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />

        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Saving..." : "Save Changes"}
        </button>
      </form>
    </div>
  );
}