"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createSalesInvoice } from "@/services/sales.service";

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
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: org } = await supabase.from("organizations").select("id").eq("owner_id", user.id).maybeSingle();
      if (!org) return;
      setOrgId(org.id);

      const { data: productData } = await supabase
        .from("products")
        .select("id, name, sku, selling_price, dealer_price")
        .eq("organization_id", org.id)
        .order("name");
      setProducts(productData ?? []);

      const { data: customerData } = await supabase
        .from("customers")
        .select("id, name, pricing_tier")
        .eq("organization_id", org.id)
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
    if (!orgId) return;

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
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">New Quotation</h1>
        <p className="text-slate-500">Create an estimate for a customer.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border p-8 space-y-6">
        <div>
          <label className="text-sm font-medium block mb-1">Customer</label>
          <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="w-full border rounded-lg p-3">
            <option value="">Select customer</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.pricing_tier === "dealer" ? "(Dealer)" : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-3">
          <label className="text-sm font-medium block">Products</label>
          {items.map((item, index) => (
            <div key={index} className="flex gap-3 items-center">
              <select
                value={item.product_id}
                onChange={(e) => handleProductChange(index, e.target.value)}
                className="flex-1 border rounded-lg p-3"
              >
                <option value="">Select product</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>
                ))}
              </select>
              <input type="number" min="1" value={item.quantity} onChange={(e) => updateItem(index, { quantity: Number(e.target.value) })} className="w-20 border rounded-lg p-3" />
              <input type="number" step="0.01" value={item.unit_price} onChange={(e) => updateItem(index, { unit_price: Number(e.target.value) })} className="w-28 border rounded-lg p-3" />
              <button type="button" onClick={() => removeLine(index)} className="text-red-600 text-sm px-2">Remove</button>
            </div>
          ))}
          <button type="button" onClick={addLine} className="text-sm font-medium text-blue-600">+ Add another product</button>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="text-sm font-medium block mb-1">Discount (₹)</label>
            <input type="number" step="0.01" value={discount} onChange={(e) => setDiscount(Number(e.target.value))} className="w-full border rounded-lg p-3" />
          </div>
          <div>
            <label className="text-sm font-medium block mb-1">Tax (%)</label>
            <input type="number" step="0.01" value={taxPercent} onChange={(e) => setTaxPercent(Number(e.target.value))} className="w-full border rounded-lg p-3" />
          </div>
          <div>
            <label className="text-sm font-medium block mb-1">Valid Until</label>
            <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="w-full border rounded-lg p-3" />
          </div>
        </div>

        <div className="border-t pt-4 space-y-1 text-sm">
          <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span>₹{subtotal.toFixed(2)}</span></div>
          <div className="flex justify-between font-semibold text-base"><span>Total</span><span>₹{total.toFixed(2)}</span></div>
        </div>

        <button type="submit" disabled={loading} className="w-full bg-black text-white rounded-lg p-3 font-medium">
          {loading ? "Saving..." : "Create Quotation"}
        </button>
      </form>
    </div>
  );
}