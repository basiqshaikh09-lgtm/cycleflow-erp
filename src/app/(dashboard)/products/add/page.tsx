"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createProduct } from "@/services/product.service";
import { getOrCreateDefaultWarehouse } from "@/services/warehouse.service";
import { recordStockMovement } from "@/services/stock-ledger.service";
import { getMyActiveOrgId } from "@/lib/get-active-org-client";
import { canAccess } from "@/lib/permissions";

const DEFAULT_CATEGORIES = ["cycle", "accessory", "spare_part", "service_item"];

export default function AddProductPage() {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);

  useEffect(() => {
    async function checkAccess() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setChecking(false); return; }
      const orgId = await getMyActiveOrgId(supabase);
      if (!orgId) { setChecking(false); return; }
      const { data: membership } = await supabase
        .from("org_members")
        .select("role")
        .eq("user_id", user.id)
        .eq("organization_id", orgId)
        .maybeSingle();
      setAllowed(canAccess(membership?.role ?? null, "Products"));
      setChecking(false);

      const { data: categoryRows } = await supabase.rpc("get_product_categories", { p_organization_id: orgId });
      const existing: string[] = (categoryRows ?? []).map((c: any) => c.category);
      setCategories(Array.from(new Set([...DEFAULT_CATEGORIES, ...existing])));
    }
    checkAccess();
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const form = new FormData(e.currentTarget);

    const orgId = await getMyActiveOrgId(supabase);
    if (!orgId) {
      toast.error("No organization found.");
      setLoading(false);
      return;
    }

    const openingStock = Number(form.get("stock")) || 0;

    const { data: newProduct, error } = await createProduct({
      organization_id: orgId,
      name: form.get("name") as string,
      sku: form.get("sku") as string,
      barcode: (form.get("barcode") as string) || undefined,
      category: ((form.get("category") as string) || "").trim().toLowerCase(),
      brand: (form.get("brand") as string) || undefined,
      hsn: (form.get("hsn") as string) || undefined,
      bin_location: (form.get("bin_location") as string) || undefined,
      purchase_price: Number(form.get("purchase_price")),
      selling_price: Number(form.get("selling_price")),
      dealer_price: form.get("dealer_price") ? Number(form.get("dealer_price")) : undefined,
      mrp: form.get("mrp") ? Number(form.get("mrp")) : undefined,
      stock: 0,
      min_stock: Number(form.get("min_stock")) || 0,
      gst_rate: Number(form.get("gst_rate")) || 18,
      price_type: (form.get("price_type") as string) || "exclusive",
    });

    if (error || !newProduct) {
      toast.error(error?.message ?? "Failed to create product.");
      setLoading(false);
      return;
    }

    if (openingStock > 0) {
      const warehouse = await getOrCreateDefaultWarehouse(supabase, orgId);
      await recordStockMovement(supabase, {
        organizationId: orgId,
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

  if (checking) return <p className="text-muted-foreground text-xs">Loading...</p>;

  if (!allowed) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">You don't have access to add products.</p>
      </div>
    );
  }

  return (
    <div className="max-w-xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Add Product</h1>
        <p className="text-muted-foreground text-xs">Create a new product for your catalog. You can add stock anytime later from the Products list.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-3">
        <input name="name" placeholder="Product Name" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="sku" placeholder="SKU" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="barcode" placeholder="Barcode (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />

        <input name="category" list="category-options" placeholder="Category (pick one or type a new one)" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <datalist id="category-options">
          {categories.map((c) => <option key={c} value={c} />)}
        </datalist>

        <input name="brand" placeholder="Brand (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="hsn" placeholder="HSN Code (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="bin_location" placeholder="Bin / Rack Location (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />

        <select name="gst_rate" defaultValue="18" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs">
          <option value="0">GST 0%</option>
          <option value="5">GST 5%</option>
          <option value="18">GST 18%</option>
          <option value="40">GST 40%</option>
        </select>

        <div className="grid grid-cols-2 gap-2">
          <input name="purchase_price" type="number" step="0.01" placeholder="Purchase Price" required className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          <input name="selling_price" type="number" step="0.01" placeholder="Selling Price" required className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        </div>

        <div>
          <label className="text-xs font-medium block mb-1 text-foreground">The Selling Price above is:</label>
          <div className="flex gap-4">
            <label className="flex items-center gap-1.5 text-xs text-foreground">
              <input type="radio" name="price_type" value="exclusive" defaultChecked /> Exclusive of GST (tax added at billing)
            </label>
            <label className="flex items-center gap-1.5 text-xs text-foreground">
              <input type="radio" name="price_type" value="inclusive" /> Inclusive of GST (tax already included)
            </label>
          </div>
        </div>

        <input name="dealer_price" type="number" step="0.01" placeholder="Dealer Price (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="mrp" type="number" step="0.01" placeholder="MRP (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />

        <div className="grid grid-cols-2 gap-2">
          <input name="stock" type="number" placeholder="Opening Stock" className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          <input name="min_stock" type="number" placeholder="Minimum Stock" className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        </div>

        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Saving..." : "Save Product"}
        </button>
      </form>
    </div>
  );
}