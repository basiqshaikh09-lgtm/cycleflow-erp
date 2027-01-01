"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createProduct } from "@/services/product.service";
import { getOrCreateDefaultWarehouse } from "@/services/warehouse.service";
import { recordStockMovement } from "@/services/stock-ledger.service";
import { getMyActiveOrgId, getMyShop } from "@/lib/get-active-org-client";
import { canManageCatalogue } from "@/lib/permissions";

import { getFriendlyErrorMessage } from "@/lib/friendly-error";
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
      const membership = await getMyShop(supabase);
      if (!membership) { setChecking(false); return; }
      const orgId = membership.orgId;
      setAllowed(canManageCatalogue(membership.role) || membership.role === "staff"); // same rule as the database
      setChecking(false);

      const { data: categoryRows } = await supabase.rpc("get_product_categories", { p_organization_id: orgId });
      const existing: string[] = (categoryRows ?? []).map((c: any) => c.category);
      setCategories(Array.from(new Set([...DEFAULT_CATEGORIES, ...existing])));
    }
    checkAccess();
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    if (!new FormData(e.currentTarget).get("gst_rate")) { toast.error("Choose the GST rate."); return; }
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
      gst_rate: Number(form.get("gst_rate")), // always chosen by the person; 0% is a real rate
      price_type: "inclusive",
    });

    if (error || !newProduct) {
      toast.error(getFriendlyErrorMessage(error));
      setLoading(false);
      return;
    }

    if (openingStock > 0) {
      try {
        const warehouse = await getOrCreateDefaultWarehouse(supabase, orgId);
        await recordStockMovement(supabase, {
          organizationId: orgId,
          productId: newProduct.id,
          warehouseId: warehouse.id,
          type: "opening",
          quantity: openingStock,
          notes: "Opening stock on product creation",
        });
      } catch {
        toast.error("The product is saved, but its opening stock is not. Add the stock with the + button in the list.", { duration: 10000 });
      }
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

  const input = "w-full border border-border bg-background text-foreground rounded-md p-2 text-xs";

  return (
    <div className="max-w-xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Add Product</h1>
        <p className="text-muted-foreground text-xs">The selling price you enter is the final customer price, GST included. You can add stock anytime later from the Products list.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-3">
        <input name="name" placeholder="Product Name" required className={input} />
        <input name="sku" placeholder="SKU" required className={input} />
        <input name="barcode" placeholder="Barcode (leave empty to create one)" className={input} />

        <input name="category" list="category-options" placeholder="Category (pick one or type a new one)" required className={input} />
        <datalist id="category-options">
          {categories.map((c) => <option key={c} value={c} />)}
        </datalist>

        <input name="brand" placeholder="Brand (optional)" className={input} />
        <input name="hsn" placeholder="HSN Code (optional)" className={input} />
        <input name="bin_location" placeholder="Bin / Rack Location (optional)" className={input} />

        <select name="gst_rate" defaultValue="" required aria-label="GST rate" className={input}>
          <option value="" disabled>Choose the GST rate</option>
          <option value="0">GST 0%</option>
          <option value="5">GST 5%</option>
          <option value="18">GST 18%</option>
          <option value="40">GST 40%</option>
        </select>

        <div className="grid grid-cols-2 gap-2">
          <label className="text-[10px] text-muted-foreground">Purchase price (before GST)
            <input name="purchase_price" type="number" min="0" step="any" required className={input} />
          </label>
          <label className="text-[10px] text-muted-foreground">Selling price (incl. GST)
            <input name="selling_price" type="number" min="0" step="any" required className={input} />
          </label>
        </div>

        <label className="text-[10px] text-muted-foreground block">Dealer price, incl. GST (optional)
          <input name="dealer_price" type="number" min="0" step="any" className={input} />
        </label>
        <label className="text-[10px] text-muted-foreground block">MRP (optional)
          <input name="mrp" type="number" min="0" step="any" className={input} />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <input name="stock" type="number" min="0" step="1" placeholder="Opening Stock" className={input} />
          <input name="min_stock" type="number" min="0" step="1" placeholder="Minimum Stock" className={input} />
        </div>

        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Saving..." : "Save Product"}
        </button>
      </form>
    </div>
  );
}
