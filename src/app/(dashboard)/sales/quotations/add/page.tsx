"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createSalesInvoice } from "@/services/sales.service";
import { getMyActiveOrgId } from "@/lib/get-active-org-client";

interface Product {
  id: string;
  name: string;
  sku: string;
  selling_price: number;
  dealer_price: number | null;
}

interface Customer {
  id: string;
  name: string;
  pricing_tier: string;
}

interface LineItem {
  product_id: string;
  quantity: number;
  unit_price: number;
}

export default function NewQuotationPage() {
  const router = useRouter();
  const supabase = createClient();

  const [orgId, setOrgId] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [items, setItems] = useState<LineItem[]>([{ product_id: "", quantity: 1, unit_price: 0 }]);
  const [discount, setDiscount] = useState(0);
  const [taxPercent, setTaxPercent] = useState(0);
  const [validUntil, setValidUntil] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function loadData() {
      const id = await getMyActiveOrgId(supabase);
      if (!id) return;
      setOrgId(id);

      const { data: productData } = await supabase
        .from("products")
        .select("id, name, sku, selling_price, dealer_price")
        .eq("organization_id", id)
        .order("name");
      setProducts(productData ?? []);

      const { data: customerData } = await supabase
        .from("customers")
        .select("id, name, pricing_tier")
        .eq("organization_id", id)
        .order("name");
      setCustomers(customerData ?? []);
    }
    loadData();
  }, []);

  function priceFor(product: Product) {
    const customer = customers.find((c) => c.id === customerId);
    if (customer?.pricing_tier === "dealer" && product.dealer_price) {
      return product.dealer_price;
    }
    return product.selling_price;
  }

  function updateItem(index: number, changes: Partial<LineItem>) {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...changes } : item)));
  }

  function handleProductChange(index: number, productId: string) {
    const product = products.find((p) => p.id === productId);
    updateItem(index, { product_id: productId, unit_price: product ? priceFor(product) : 0 });
  }

  function addLine() {
    setItems((prev) => [...prev, { product_id: "", quantity: 1, unit_price: 0 }]);
  }

  function removeLine(index: number) {
    setItems((prev) => prev.filter((_, i) => i !== index));
  }

  const subtotal = items.reduce((sum, i) => sum + i.quantity * i.unit_price, 0);
  const afterDiscount = subtotal - discount;
  const tax = (afterDiscount * taxPercent) / 100;
  const total = afterDiscount + tax;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!orgId) {
      toast.error("No organization found.");
      return;
    }

    const validItems = items.filter((i) => i.product_id && i.quantity > 0);
    if (validItems.length === 0) {
      toast.error("Add at least one product.");
      return;
    }

    setLoading(true);
    try {
      const quote = await createSalesInvoice(supabase, {
        organizationId: orgId,
        customerId: customerId || undefined,
        items: validItems,
        discount,
        taxPercent,
        paymentMethod: "cash",
        amountPaid: 0,
        type: "quotation",
        validUntil: validUntil || undefined,
      });

      toast.success("Quotation created.");
      router.push(`/sales/quotations/${quote.id}`);
    } catch (err: any) {
      toast.error(err.message ?? "Failed to create quotation.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">New Quotation</h1>
        <p className="text-muted-foreground text-xs">Create an estimate for a customer</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-4">
        <div>
          <label className="text-xs font-medium block mb-1 text-foreground">Customer</label>
          <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs">
            <option value="">Select customer</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.pricing_tier === "dealer" ? "(Dealer)" : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-medium block text-foreground">Products</label>
          {items.map((item, index) => (
            <div key={index} className="flex gap-2 items-center">
              <select
                value={item.product_id}
                onChange={(e) => handleProductChange(index, e.target.value)}
                className="flex-1 border border-border bg-background text-foreground rounded-md p-2 text-xs"
              >
                <option value="">Select product</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>
                ))}
              </select>
              <input type="number" min="1" value={item.quantity} onChange={(e) => updateItem(index, { quantity: Number(e.target.value) })} className="w-16 border border-border bg-background rounded-md p-2 text-xs" />
              <input type="number" step="0.01" value={item.unit_price} onChange={(e) => updateItem(index, { unit_price: Number(e.target.value) })} className="w-24 border border-border bg-background rounded-md p-2 text-xs" />
              <button type="button" onClick={() => removeLine(index)} className="text-red-600 text-xs px-1">Remove</button>
            </div>
          ))}
          <button type="button" onClick={addLine} className="text-xs font-medium text-brand">+ Add another product</button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="text-xs font-medium block mb-1 text-foreground">Discount (₹)</label>
            <input type="number" step="0.01" value={discount} onChange={(e) => setDiscount(Number(e.target.value))} className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1 text-foreground">Tax (%)</label>
            <input type="number" step="0.01" value={taxPercent} onChange={(e) => setTaxPercent(Number(e.target.value))} className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1 text-foreground">Valid Until</label>
            <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          </div>
        </div>

        <div className="border-t border-border pt-3 space-y-1 text-xs">
          <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span className="text-foreground">₹{subtotal.toFixed(0)}</span></div>
          <div className="flex justify-between font-semibold text-sm text-foreground"><span>Total</span><span>₹{total.toFixed(0)}</span></div>
        </div>

        <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Saving..." : "Create Quotation"}
        </button>
      </form>
    </div>
  );
}