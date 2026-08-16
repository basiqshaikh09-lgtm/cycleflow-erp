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

export default function AddProductPage() {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);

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
        <p className="text-muted-foreground text-xs">Create a new product for your catalog</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-3">
        <input name="name" placeholder="Product Name" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="sku" placeholder="SKU" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="barcode" placeholder="Barcode (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />

        <select name="category" required className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs">
          <option value="cycle">Cycle</option>
          <option value="accessory">Accessory</option>
          <option value="spare_part">Spare Part</option>
          <option value="service_item">Service Item</option>
        </select>

        <input name="brand" placeholder="Brand (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="hsn" placeholder="HSN Code (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        <input name="bin_location" placeholder="Bin / Rack Location (optional)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />

        <div className="grid grid-cols-2 gap-2">
          <input name="purchase_price" type="number" step="0.01" placeholder="Purchase Price" required className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          <input name="selling_price" type="number" step="0.01" placeholder="Selling Price" required className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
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