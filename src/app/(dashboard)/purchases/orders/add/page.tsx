"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createPurchaseOrder } from "@/services/purchase-order.service";
import { getMyActiveOrgId } from "@/lib/get-active-org-client";
import { canAccess } from "@/lib/permissions";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import { formatMoney } from "@/lib/money";
import { fetchAll } from "@/lib/fetch-all";

interface Product { id: string; name: string; sku: string; purchase_price: number; }
interface Supplier { id: string; name: string; }
interface Line { product_id: string; quantity: number; unit_cost: number; }

export default function NewPurchaseOrderPage() {
  const router = useRouter();
  const supabase = createClient();

  const [orgId, setOrgId] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierId, setSupplierId] = useState("");
  const [expectedDelivery, setExpectedDelivery] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<Line[]>([{ product_id: "", quantity: 1, unit_cost: 0 }]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setChecking(false); return; }
      const id = await getMyActiveOrgId(supabase);
      if (!id) { setChecking(false); return; }
      setOrgId(id);

      const { data: membership } = await supabase
        .from("org_members").select("role").eq("user_id", user.id).eq("organization_id", id).maybeSingle();
      setAllowed(canAccess(membership?.role ?? null, "Purchases"));
      setChecking(false);

      try {
        const productData = await fetchAll<any>((from, to) =>
          supabase.from("products").select("id, name, sku, purchase_price").eq("organization_id", id).order("name").order("id").range(from, to)
        );
        setProducts(productData);
        const supplierData = await fetchAll<any>((from, to) =>
          supabase.from("suppliers").select("id, name").eq("organization_id", id).order("name").order("id").range(from, to)
        );
        setSuppliers(supplierData);
      } catch (err) {
        console.error("Could not load products and suppliers:", err);
      }
    }
    load();
  }, []);

  function updateLine(index: number, changes: Partial<Line>) {
    setLines((prev) => prev.map((l, i) => (i === index ? { ...l, ...changes } : l)));
  }

  function selectProduct(index: number, productId: string) {
    const product = products.find((p) => p.id === productId);
    updateLine(index, { product_id: productId, unit_cost: product ? Number(product.purchase_price) : 0 });
  }

  const estimate = lines.reduce((sum, l) => sum + l.quantity * l.unit_cost, 0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    if (!orgId) { toast.error("No organization found."); return; }
    if (!supplierId) { toast.error("Choose a supplier."); return; }

    const valid = lines.filter((l) => l.product_id && l.quantity > 0);
    if (valid.length === 0) { toast.error("Add at least one product."); return; }
    const ids = valid.map((l) => l.product_id);
    if (new Set(ids).size !== ids.length) { toast.error("Each product can only appear once on an order."); return; }

    setLoading(true);
    try {
      const po = await createPurchaseOrder(supabase, {
        organizationId: orgId,
        supplierId,
        items: valid.map((l) => ({ product_id: l.product_id, quantity: l.quantity, unit_cost: l.unit_cost })),
        expectedDelivery: expectedDelivery || undefined,
        notes: notes || undefined,
      });
      toast.success("Order created. No stock has been added yet.");
      router.push(`/purchases/orders/${po.id}`);
      router.refresh();
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
      setLoading(false);
    }
  }

  if (checking) return <p className="text-muted-foreground text-xs">Loading...</p>;
  if (!allowed) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Purchases.</p></div>;
  }

  const input = "w-full min-w-0 border border-border bg-background text-foreground rounded-md p-2 text-xs";

  return (
    <div className="max-w-2xl space-y-3">
      <div>
        <Link prefetch={false} href="/purchases/orders" className="text-xs text-brand">← Back to Orders</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">New Purchase Order</h1>
        <p className="text-muted-foreground text-xs">What you are ordering from the supplier. Stock is added only when you confirm their bill.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-4 space-y-3">
        <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={input} required>
          <option value="">Select supplier</option>
          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>

        <div className="space-y-2">
          {lines.map((line, index) => (
            <div key={index} className="border border-border rounded-md p-2.5 space-y-2">
              <select value={line.product_id} onChange={(e) => selectProduct(index, e.target.value)} className={input}>
                <option value="">Select product</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
              </select>
              <div className="grid grid-cols-3 gap-2 items-end">
                <label className="text-[10px] text-muted-foreground">Qty
                  <input type="number" min="1" value={line.quantity} onChange={(e) => updateLine(index, { quantity: Math.max(0, Math.round(Number(e.target.value))) })} className={input} />
                </label>
                <label className="text-[10px] text-muted-foreground">Expected cost
                  <input type="number" min="0" value={line.unit_cost} onChange={(e) => updateLine(index, { unit_cost: Number(e.target.value) })} className={input} />
                </label>
                <button type="button" onClick={() => setLines((prev) => prev.length === 1 ? prev : prev.filter((_, i) => i !== index))} className="text-red-600 text-xs pb-2 text-left">Remove</button>
              </div>
            </div>
          ))}
          <button type="button" onClick={() => setLines((prev) => [...prev, { product_id: "", quantity: 1, unit_cost: 0 }])} className="text-xs font-medium text-brand">
            + Add another product
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <label className="text-[10px] text-muted-foreground">Expected delivery (optional)
            <input type="date" value={expectedDelivery} onChange={(e) => setExpectedDelivery(e.target.value)} className={input} />
          </label>
          <label className="text-[10px] text-muted-foreground">Notes (optional)
            <input value={notes} onChange={(e) => setNotes(e.target.value)} className={input} />
          </label>
        </div>

        <div className="flex justify-between text-xs border-t border-border pt-2">
          <span className="text-muted-foreground">Estimated value (before GST)</span>
          <span className="font-semibold text-foreground">{formatMoney(estimate)}</span>
        </div>

        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Creating..." : "Create Order"}
        </button>
      </form>
    </div>
  );
}
