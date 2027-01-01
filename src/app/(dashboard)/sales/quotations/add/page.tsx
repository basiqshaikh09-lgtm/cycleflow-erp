"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createSalesInvoice } from "@/services/sales.service";
import { getMyShop } from "@/lib/get-active-org-client";
import { canAccess } from "@/lib/permissions";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import { computeInclusiveTotals, formatMoney } from "@/lib/money";
import { fetchAll } from "@/lib/fetch-all";

interface Product {
  id: string;
  name: string;
  sku: string;
  selling_price: number;
  dealer_price: number | null;
  gst_rate: number | null;
}

interface Customer {
  id: string;
  name: string;
  pricing_tier: string;
}

interface LineItem {
  product_id: string;
  quantity: number;
  unit_price: number; // GST included
}

export default function NewQuotationPage() {
  const router = useRouter();
  const supabase = createClient();

  const [orgId, setOrgId] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [items, setItems] = useState<LineItem[]>([{ product_id: "", quantity: 1, unit_price: 0 }]);
  const [discount, setDiscount] = useState(0);
  const [validUntil, setValidUntil] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function loadData() {
      const membership = await getMyShop(supabase);
      if (!membership) { setChecking(false); return; }
      const id = membership.orgId;
      setOrgId(id);
      setAllowed(canAccess(membership.role ?? null, "Sales"));
      setChecking(false);

      try {
        const [productData, customerData] = await Promise.all([fetchAll<any>((from, to) =>
          supabase
            .from("products")
            .select("id, name, sku, selling_price, dealer_price, gst_rate")
            .eq("organization_id", id)
            .order("name")
            .order("id")
            .range(from, to)
        ), fetchAll<any>((from, to) =>
          supabase
            .from("customers")
            .select("id, name, pricing_tier")
            .eq("organization_id", id)
            .order("name")
            .order("id")
            .range(from, to)
        )]);
        setProducts(productData);
        setCustomers(customerData);
      } catch (err) {
        console.error("Could not load products and customers:", err);
      }
    }
    loadData();
  }, []);

  function priceFor(product: Product, forCustomer = customerId) {
    const customer = customers.find((c) => c.id === forCustomer);
    if (customer?.pricing_tier === "dealer" && product.dealer_price) return Number(product.dealer_price);
    return Number(product.selling_price);
  }

  // A dealer has other prices. Lines with a price typed by hand keep it.
  function changeCustomer(id: string) {
    setItems((prev) => prev.map((item) => {
      const product = products.find((p) => p.id === item.product_id);
      return product && item.unit_price === priceFor(product) ? { ...item, unit_price: priceFor(product, id) } : item;
    }));
    setCustomerId(id);
  }

  function updateItem(index: number, changes: Partial<LineItem>) {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...changes } : item)));
  }

  function handleProductChange(index: number, productId: string) {
    const product = products.find((p) => p.id === productId);
    updateItem(index, { product_id: productId, unit_price: product ? priceFor(product) : 0 });
  }

  const validItems = items.filter((i) => i.product_id && i.quantity > 0);
  const rateOf = (productId: string) => Number(products.find((p) => p.id === productId)?.gst_rate ?? 18);
  const totals = computeInclusiveTotals(
    validItems.map((i) => ({ amount: i.quantity * i.unit_price, gstRate: rateOf(i.product_id) })),
    discount
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    if (!orgId) { toast.error("No organization found."); return; }
    if (validItems.length === 0) { toast.error("Add at least one product."); return; }
    if (totals.discountTooHigh) { toast.error("The discount is more than the quotation amount."); return; }

    setLoading(true);
    try {
      await createSalesInvoice(supabase, {
        organizationId: orgId,
        customerId: customerId || undefined,
        items: validItems,
        discount: totals.discount,
        paymentMethod: "cash",
        amountPaid: 0,
        type: "quotation",
        validUntil: validUntil || undefined,
      });

      toast.success("Quotation created.");
      router.push("/sales/quotations");
      router.refresh();
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
      setLoading(false);
    }
  }

  if (checking) return <p className="text-muted-foreground text-xs">Loading...</p>;
  if (!allowed) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Sales.</p></div>;
  }

  const input = "w-full min-w-0 border border-border bg-background text-foreground rounded-md p-2 text-xs";

  return (
    <div className="max-w-2xl space-y-3">
      <div>
        <Link prefetch={false} href="/sales/quotations" className="text-xs text-brand">← Back to Quotations</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">New Quotation</h1>
        <p className="text-muted-foreground text-xs">Prices include GST. The GST inside is worked out automatically from each product's rate.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-4 space-y-3">
        <select value={customerId} onChange={(e) => changeCustomer(e.target.value)} className={input}>
          <option value="">Select customer</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>{c.name} {c.pricing_tier === "dealer" ? "(Dealer)" : ""}</option>
          ))}
        </select>

        <div className="space-y-2">
          {items.map((item, index) => (
            <div key={index} className="border border-border rounded-md p-2.5 space-y-2">
              <select value={item.product_id} onChange={(e) => handleProductChange(index, e.target.value)} className={input}>
                <option value="">Select product</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
              </select>
              <div className="grid grid-cols-3 gap-2 items-end">
                <label className="text-[10px] text-muted-foreground">Qty
                  <input type="number" min="1" value={item.quantity} onChange={(e) => updateItem(index, { quantity: Math.max(1, Math.round(Number(e.target.value))) })} className={input} />
                </label>
                <label className="text-[10px] text-muted-foreground">Rate (incl. GST)
                  <input type="number" min="0" step="any" value={item.unit_price} onChange={(e) => updateItem(index, { unit_price: Number(e.target.value) })} className={input} />
                </label>
                <button type="button" onClick={() => setItems((prev) => prev.length === 1 ? prev : prev.filter((_, i) => i !== index))} className="text-red-600 text-xs pb-2 text-left">Remove</button>
              </div>
            </div>
          ))}
          <button type="button" onClick={() => setItems((prev) => [...prev, { product_id: "", quantity: 1, unit_price: 0 }])} className="text-xs font-medium text-brand">+ Add another product</button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <label className="text-[10px] text-muted-foreground">Discount (₹), off the whole amount
            <input type="number" min="0" value={discount} onChange={(e) => setDiscount(Number(e.target.value))} className={input} />
          </label>
          <label className="text-[10px] text-muted-foreground">Valid until
            <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className={input} />
          </label>
        </div>

        <div className="border-t border-border pt-3 space-y-1 text-xs">
          <div className="flex justify-between"><span className="text-muted-foreground">Subtotal (incl. GST)</span><span className="text-foreground">{formatMoney(totals.gross)}</span></div>
          {totals.discount > 0 && <div className="flex justify-between"><span className="text-muted-foreground">Discount</span><span className="text-foreground">-{formatMoney(totals.discount)}</span></div>}
          <div className="flex justify-between font-semibold text-sm text-foreground border-t border-border pt-1"><span>Total</span><span>{formatMoney(totals.total)}</span></div>
          <div className="flex justify-between text-[11px] text-muted-foreground"><span>Taxable value {formatMoney(totals.taxable)}</span><span>GST included {formatMoney(totals.tax)}</span></div>
        </div>

        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2.5 text-xs font-medium">
          {loading ? "Saving..." : "Create Quotation"}
        </button>
      </form>
    </div>
  );
}
