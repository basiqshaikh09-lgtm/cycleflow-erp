"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { CorrectOldBills, correctOldBills } from "@/components/correct-old-bills";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";

export default function EditProductForm({ product, categories }: { product: any; categories: string[] }) {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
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
        gst_rate: Number(form.get("gst_rate") ?? 18), // 0% is a real rate: never replace it with 18
        price_type: "inclusive",
      })
      .eq("id", product.id);

    setLoading(false);

    if (error) {
      toast.error(getFriendlyErrorMessage(error));
      return;
    }

    let extra = "";
    try {
      extra = await correctOldBills(supabase, form, "product", product.id);
    } catch (err) {
      toast.error(`Product saved, but old bills were not corrected: ${getFriendlyErrorMessage(err)}`);
    }
    toast.success(`Product updated.${extra}`);
    router.push("/products");
    router.refresh();
  }

  const input = "w-full border border-border bg-background text-foreground rounded-md p-2 text-xs";

  return (
    <div className="max-w-xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Edit Product</h1>
        <p className="text-muted-foreground text-xs">
          The selling price is the final customer price, GST included. Stock is managed via <Link prefetch={false} href="/inventory/adjust" className="text-brand underline">Adjust Stock</Link>, transfers, or the "+" quick-add button on the Products list.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-3">
        <input name="name" defaultValue={product.name} placeholder="Product Name" required className={input} />
        <input name="sku" defaultValue={product.sku} placeholder="SKU" required className={input} />
        <input name="barcode" defaultValue={product.barcode ?? ""} placeholder="Barcode" className={input} />

        <input name="category" list="category-options" defaultValue={product.category} placeholder="Category (pick one or type a new one)" required className={input} />
        <datalist id="category-options">
          {categories.map((c) => <option key={c} value={c} />)}
        </datalist>

        <input name="brand" defaultValue={product.brand ?? ""} placeholder="Brand (optional)" className={input} />
        <input name="hsn" defaultValue={product.hsn ?? ""} placeholder="HSN Code (optional)" className={input} />
        <input name="bin_location" defaultValue={product.bin_location ?? ""} placeholder="Bin / Rack Location (optional)" className={input} />

        <select name="gst_rate" defaultValue={product.gst_rate ?? 18} className={input}>
          <option value="0">GST 0%</option>
          <option value="5">GST 5%</option>
          <option value="18">GST 18%</option>
          <option value="40">GST 40%</option>
        </select>

        <div className="grid grid-cols-2 gap-2">
          <label className="text-[10px] text-muted-foreground">Purchase price (before GST)
            <input name="purchase_price" type="number" min="0" step="any" defaultValue={product.purchase_price} required className={input} />
          </label>
          <label className="text-[10px] text-muted-foreground">Selling price (incl. GST)
            <input name="selling_price" type="number" min="0" step="any" defaultValue={product.selling_price} required className={input} />
          </label>
        </div>

        <label className="text-[10px] text-muted-foreground block">Dealer price, incl. GST (optional)
          <input name="dealer_price" type="number" min="0" step="any" defaultValue={product.dealer_price ?? ""} className={input} />
        </label>
        <label className="text-[10px] text-muted-foreground block">MRP (optional)
          <input name="mrp" type="number" min="0" step="any" defaultValue={product.mrp ?? ""} className={input} />
        </label>
        <label className="text-[10px] text-muted-foreground block">Minimum stock
          <input name="min_stock" type="number" defaultValue={product.min_stock} className={input} />
        </label>

        <CorrectOldBills what="the name, SKU and HSN code" />

        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Saving..." : "Save Changes"}
        </button>
      </form>
    </div>
  );
}
