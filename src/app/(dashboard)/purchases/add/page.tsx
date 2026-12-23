"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createPurchaseInvoice } from "@/services/purchase.service";
import { getMyActiveOrgId } from "@/lib/get-active-org-client";
import { canAccess } from "@/lib/permissions";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import { computeBillTotals, formatMoney, GST_RATES, roundMoney } from "@/lib/money";
import { fetchAll } from "@/lib/fetch-all";

interface Product { id: string; name: string; sku: string; purchase_price: number; stock: number; gst_rate: number; }
interface Supplier { id: string; name: string; }
interface LineItem { product_id: string; quantity: number; unit_cost: number; gst_rate: number; }

export default function NewPurchasePage() {
  const router = useRouter();
  const supabase = createClient();

  const [orgId, setOrgId] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierId, setSupplierId] = useState("");
  const [items, setItems] = useState<LineItem[]>([{ product_id: "", quantity: 1, unit_cost: 0, gst_rate: 18 }]);
  const [discount, setDiscount] = useState(0);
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
        .from("org_members").select("role").eq("user_id", user.id).eq("organization_id", id).maybeSingle();
      setAllowed(canAccess(membership?.role ?? null, "Purchases"));
      setChecking(false);

      try {
        const productData = await fetchAll<any>((from, to) =>
          supabase.from("products").select("id, name, sku, purchase_price, stock, gst_rate").eq("organization_id", id).order("name").order("id").range(from, to)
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
    loadData();
  }, []);

  function updateItem(index: number, changes: Partial<LineItem>) {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...changes } : item)));
  }

  function handleProductChange(index: number, productId: string) {
    const product = products.find((p) => p.id === productId);
    updateItem(index, {
      product_id: productId,
      unit_cost: product ? Number(product.purchase_price) : 0,
      gst_rate: product?.gst_rate ?? 18,
    });
  }

  const validItems = items.filter((i) => i.product_id && i.quantity > 0);
  const totals = computeBillTotals(validItems.map((i) => ({ amount: i.quantity * i.unit_cost, gstRate: i.gst_rate })), discount);
  const paid = roundMoney(amountPaid);
  const due = totals.total - paid;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    if (!orgId) { toast.error("No organization found."); return; }
    if (validItems.length === 0) { toast.error("Add at least one product."); return; }
    if (totals.discountTooHigh) { toast.error("The discount is more than the bill amount."); return; }
    if (paid < 0 || paid > totals.total) { toast.error("Amount paid can't be more than the bill total."); return; }

    setLoading(true);
    try {
      await createPurchaseInvoice(supabase, {
        organizationId: orgId,
        supplierId: supplierId || undefined,
        items: validItems.map((i) => ({ product_id: i.product_id, quantity: i.quantity, unit_cost: i.unit_cost, gst_rate: i.gst_rate })),
        discount: totals.discount,
        paymentMethod,
        amountPaid: paid,
      });
      toast.success("Purchase recorded.");
      router.push("/purchases");
      router.refresh();
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
      setLoading(false);
    }
  }

  if (checking) return <p className="text-muted-foreground text-xs">Loading...</p>;
  if (!allowed) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to record purchases.</p></div>;
  }

  const input = "w-full min-w-0 border border-border bg-background text-foreground rounded-md p-2 text-xs";

  return (
    <div className="max-w-2xl space-y-3">
      <div>
        <Link prefetch={false} href="/purchases" className="text-xs text-brand">← Back to Purchases</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">New Purchase (direct bill)</h1>
        <p className="text-muted-foreground text-xs">For a bill with no purchase order. Stock is added when you save. To receive against an order, open the order and use Add Purchase Bill.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-4 space-y-3">
        <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={input}>
          <option value="">No supplier</option>
          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>

        <div className="space-y-2">
          {items.map((item, index) => (
            <div key={index} className="border border-border rounded-md p-2.5 space-y-2">
              <select value={item.product_id} onChange={(e) => handleProductChange(index, e.target.value)} className={input}>
                <option value="">Select product</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku}) — stock {p.stock}</option>)}
              </select>
              <div className="grid grid-cols-3 gap-2">
                <label className="text-[10px] text-muted-foreground">Qty
                  <input type="number" min="1" value={item.quantity} onChange={(e) => updateItem(index, { quantity: Math.max(0, Math.round(Number(e.target.value))) })} className={input} />
                </label>
                <label className="text-[10px] text-muted-foreground">Cost
                  <input type="number" min="0" value={item.unit_cost} onChange={(e) => updateItem(index, { unit_cost: Number(e.target.value) })} className={input} />
                </label>
                <label className="text-[10px] text-muted-foreground">GST
                  <select value={item.gst_rate} onChange={(e) => updateItem(index, { gst_rate: Number(e.target.value) })} className={input}>
                    {GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
                  </select>
                </label>
              </div>
              <button type="button" onClick={() => setItems((prev) => prev.length === 1 ? prev : prev.filter((_, i) => i !== index))} className="text-red-600 text-[10px]">Remove</button>
            </div>
          ))}
          <button type="button" onClick={() => setItems((prev) => [...prev, { product_id: "", quantity: 1, unit_cost: 0, gst_rate: 18 }])} className="text-xs font-medium text-brand">
            + Add another product
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <label className="text-[10px] text-muted-foreground">Discount (₹)
            <input type="number" min="0" value={discount} onChange={(e) => setDiscount(Number(e.target.value))} className={input} />
          </label>
          <label className="text-[10px] text-muted-foreground">Payment method
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className={input}>
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="card">Card</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="credit">Credit</option>
            </select>
          </label>
          <label className="text-[10px] text-muted-foreground">Amount paid (₹)
            <input type="number" min="0" value={amountPaid} onChange={(e) => setAmountPaid(Number(e.target.value))} className={input} />
          </label>
        </div>
        <button type="button" onClick={() => setAmountPaid(totals.total)} className="text-[10px] text-brand">Pay full amount ({formatMoney(totals.total)})</button>

        <div className="border-t border-border pt-3 space-y-1 text-xs">
          <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span className="text-foreground">{formatMoney(totals.subtotal)}</span></div>
          {totals.discount > 0 && <div className="flex justify-between"><span className="text-muted-foreground">Discount</span><span className="text-foreground">-{formatMoney(totals.discount)}</span></div>}
          <div className="flex justify-between"><span className="text-muted-foreground">GST</span><span className="text-foreground">+{formatMoney(totals.tax)}</span></div>
          <div className="flex justify-between font-semibold text-sm"><span className="text-foreground">Total</span><span className="text-foreground">{formatMoney(totals.total)}</span></div>
          <div className="flex justify-between font-medium text-red-600"><span>Due</span><span>{formatMoney(Math.max(due, 0))}</span></div>
        </div>

        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2.5 text-xs font-medium">
          {loading ? "Saving..." : "Record Purchase"}
        </button>
      </form>
    </div>
  );
}
