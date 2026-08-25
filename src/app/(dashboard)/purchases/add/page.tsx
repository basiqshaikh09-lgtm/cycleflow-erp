"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createPurchaseInvoice } from "@/services/purchase.service";
import { getMyActiveOrgId } from "@/lib/get-active-org-client";
import { canAccess } from "@/lib/permissions";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";

interface Product { id: string; name: string; sku: string; purchase_price: number; stock: number; }
interface Supplier { id: string; name: string; }
interface LineItem { product_id: string; quantity: number; unit_cost: number; }

export default function NewPurchasePage() {
  const router = useRouter();
  const supabase = createClient();

  const [orgId, setOrgId] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierId, setSupplierId] = useState<string>("");
  const [items, setItems] = useState<LineItem[]>([{ product_id: "", quantity: 1, unit_cost: 0 }]);
  const [discount, setDiscount] = useState(0);
  const [taxPercent, setTaxPercent] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [amountPaid, setAmountPaid] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function loadData() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setChecking(false); return; }

      const id = await getMyActiveOrgId(supabase);
      if (!id) { setChecking(false); return; }
      setOrgId(id);

      const { data: membership } = await supabase
        .from("org_members")
        .select("role")
        .eq("user_id", user.id)
        .eq("organization_id", id)
        .maybeSingle();
      setAllowed(canAccess(membership?.role ?? null, "Purchases"));
      setChecking(false);

      const { data: productData } = await supabase.from("products").select("id, name, sku, purchase_price, stock").eq("organization_id", id).order("name");
      setProducts(productData ?? []);

      const { data: supplierData } = await supabase.from("suppliers").select("id, name").eq("organization_id", id).order("name");
      setSuppliers(supplierData ?? []);
    }
    loadData();
  }, []);

  function updateItem(index: number, changes: Partial<LineItem>) {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...changes } : item)));
  }

  function handleProductChange(index: number, productId: string) {
    const product = products.find((p) => p.id === productId);
    updateItem(index, { product_id: productId, unit_cost: product ? product.purchase_price : 0 });
  }

  function addLine() { setItems((prev) => [...prev, { product_id: "", quantity: 1, unit_cost: 0 }]); }
  function removeLine(index: number) { setItems((prev) => prev.filter((_, i) => i !== index)); }

  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unit_cost, 0);
  const afterDiscount = subtotal - discount;
  const tax = (afterDiscount * taxPercent) / 100;
  const total = afterDiscount + tax;
  const due = total - amountPaid;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!orgId) {
      toast.error("No organization found.");
      return;
    }
    const validItems = items.filter((i) => i.product_id && i.quantity > 0);
    if (validItems.length === 0) { toast.error("Add at least one product."); return; }

    setLoading(true);
    try {
      await createPurchaseInvoice(supabase, { organizationId: orgId, supplierId: supplierId || undefined, items: validItems, discount, taxPercent, paymentMethod, amountPaid });
      toast.success("Purchase recorded.");
      router.push("/purchases");
      router.refresh();
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  if (checking) return <p className="text-muted-foreground text-xs">Loading...</p>;

  if (!allowed) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">You don't have access to record purchases.</p>
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">New Purchase</h1>
        <p className="text-muted-foreground text-xs">Record stock received from a supplier</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-4">
        <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs">
          <option value="">No supplier</option>
          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>

        <div className="space-y-2">
          {items.map((item, index) => (
            <div key={index} className="flex gap-2 items-center">
              <select value={item.product_id} onChange={(e) => handleProductChange(index, e.target.value)} className="flex-1 border border-border bg-background text-foreground rounded-md p-2 text-xs">
                <option value="">Select product</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku}) — stock: {p.stock}</option>)}
              </select>
              <input type="number" min="1" value={item.quantity} onChange={(e) => updateItem(index, { quantity: Number(e.target.value) })} className="w-16 border border-border bg-background rounded-md p-2 text-xs" />
              <input type="number" step="0.01" value={item.unit_cost} onChange={(e) => updateItem(index, { unit_cost: Number(e.target.value) })} className="w-24 border border-border bg-background rounded-md p-2 text-xs" />
              <button type="button" onClick={() => removeLine(index)} className="text-red-600 text-xs px-1">Remove</button>
            </div>
          ))}
          <button type="button" onClick={addLine} className="text-xs font-medium text-brand">+ Add another product</button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <input type="number" step="0.01" value={discount} onChange={(e) => setDiscount(Number(e.target.value))} placeholder="Discount (₹)" className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />

        </div>          <div>
            <div className="flex gap-1 mb-1.5">
              {[0, 5, 18, 40].map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setTaxPercent(rate)}
                  className={`flex-1 text-xs rounded-md py-1 border ${taxPercent === rate ? "bg-brand text-brand-foreground border-brand" : "border-border text-foreground"}`}
                >
                  {rate}%
                </button>
              ))}
            </div>
            <input type="number" step="0.01" value={taxPercent} onChange={(e) => setTaxPercent(Number(e.target.value))} placeholder="Tax (%)" className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          </div>

        <div className="grid grid-cols-2 gap-2">
          <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="border border-border bg-background text-foreground rounded-md p-2 text-xs">
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
            <option value="card">Card</option>
            <option value="credit">Credit</option>
          </select>
          <input type="number" step="0.01" value={amountPaid} onChange={(e) => setAmountPaid(Number(e.target.value))} placeholder="Amount Paid" className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
        </div>

        <div className="border-t border-border pt-3 space-y-1 text-xs">
          <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span className="text-foreground">₹{subtotal.toFixed(2)}</span></div>
          <div className="flex justify-between font-semibold"><span className="text-foreground">Total</span><span className="text-foreground">₹{total.toFixed(2)}</span></div>
          <div className="flex justify-between text-red-600 font-medium"><span>Due</span><span>₹{due.toFixed(2)}</span></div>
        </div>

        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Saving..." : "Record Purchase"}
        </button>
      </form>
    </div>
  );
}