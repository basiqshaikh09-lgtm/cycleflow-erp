"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createPurchaseInvoice } from "@/services/purchase.service";

interface Product {
  id: string;
  name: string;
  sku: string;
  purchase_price: number;
  stock: number;
}

interface Supplier {
  id: string;
  name: string;
}

interface LineItem {
  product_id: string;
  quantity: number;
  unit_cost: number;
}

export default function NewPurchasePage() {
  const router = useRouter();
  const supabase = createClient();

  const [orgId, setOrgId] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierId, setSupplierId] = useState<string>("");
  const [items, setItems] = useState<LineItem[]>([
    { product_id: "", quantity: 1, unit_cost: 0 },
  ]);
  const [discount, setDiscount] = useState(0);
  const [taxPercent, setTaxPercent] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [amountPaid, setAmountPaid] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function loadData() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data: org } = await supabase
        .from("organizations")
        .select("id")
        .eq("owner_id", user.id)
        .maybeSingle();
      if (!org) return;

      setOrgId(org.id);

      const { data: productData } = await supabase
        .from("products")
        .select("id, name, sku, purchase_price, stock")
        .eq("organization_id", org.id)
        .order("name");
      setProducts(productData ?? []);

      const { data: supplierData } = await supabase
        .from("suppliers")
        .select("id, name")
        .eq("organization_id", org.id)
        .order("name");
      setSuppliers(supplierData ?? []);
    }
    loadData();
  }, []);

  function updateItem(index: number, changes: Partial<LineItem>) {
    setItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...changes } : item))
    );
  }

  function handleProductChange(index: number, productId: string) {
    const product = products.find((p) => p.id === productId);
    updateItem(index, {
      product_id: productId,
      unit_cost: product ? product.purchase_price : 0,
    });
  }

  function addLine() {
    setItems((prev) => [...prev, { product_id: "", quantity: 1, unit_cost: 0 }]);
  }

  function removeLine(index: number) {
    setItems((prev) => prev.filter((_, i) => i !== index));
  }

  const subtotal = items.reduce(
    (sum, item) => sum + item.quantity * item.unit_cost,
    0
  );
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
    if (validItems.length === 0) {
      toast.error("Add at least one product.");
      return;
    }

    setLoading(true);

    try {
      await createPurchaseInvoice(supabase, {
        organizationId: orgId,
        supplierId: supplierId || undefined,
        items: validItems,
        discount,
        taxPercent,
        paymentMethod,
        amountPaid,
      });

      toast.success("Purchase recorded.");
      router.push("/purchases");
      router.refresh();
    } catch (err: any) {
      toast.error(err.message ?? "Failed to record purchase.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">New Purchase</h1>
        <p className="text-slate-500">Record stock received from a supplier.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border p-8 space-y-6">
        <div>
          <label className="text-sm font-medium block mb-1">Supplier</label>
          <select
            value={supplierId}
            onChange={(e) => setSupplierId(e.target.value)}
            className="w-full border rounded-lg p-3"
          >
            <option value="">No supplier</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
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
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku}) — current stock: {p.stock}
                  </option>
                ))}
              </select>

              <input
                type="number"
                min="1"
                value={item.quantity}
                onChange={(e) =>
                  updateItem(index, { quantity: Number(e.target.value) })
                }
                className="w-20 border rounded-lg p-3"
              />

              <input
                type="number"
                step="0.01"
                value={item.unit_cost}
                onChange={(e) =>
                  updateItem(index, { unit_cost: Number(e.target.value) })
                }
                className="w-28 border rounded-lg p-3"
              />

              <button
                type="button"
                onClick={() => removeLine(index)}
                className="text-red-600 text-sm px-2"
              >
                Remove
              </button>
            </div>
          ))}

          <button
            type="button"
            onClick={addLine}
            className="text-sm font-medium text-blue-600"
          >
            + Add another product
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium block mb-1">Discount (₹)</label>
            <input
              type="number"
              step="0.01"
              value={discount}
              onChange={(e) => setDiscount(Number(e.target.value))}
              className="w-full border rounded-lg p-3"
            />
          </div>
          <div>
            <label className="text-sm font-medium block mb-1">Tax (%)</label>
            <input
              type="number"
              step="0.01"
              value={taxPercent}
              onChange={(e) => setTaxPercent(Number(e.target.value))}
              className="w-full border rounded-lg p-3"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium block mb-1">Payment Method</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full border rounded-lg p-3"
            >
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="card">Card</option>
              <option value="credit">Credit</option>
            </select>
          </div>
          <div>
            <label className="text-sm font-medium block mb-1">Amount Paid (₹)</label>
            <input
              type="number"
              step="0.01"
              value={amountPaid}
              onChange={(e) => setAmountPaid(Number(e.target.value))}
              className="w-full border rounded-lg p-3"
            />
          </div>
        </div>

        <div className="border-t pt-4 space-y-1 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">Subtotal</span>
            <span>₹{subtotal.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Discount</span>
            <span>-₹{discount.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Tax</span>
            <span>+₹{tax.toFixed(2)}</span>
          </div>
          <div className="flex justify-between font-semibold text-base">
            <span>Total</span>
            <span>₹{total.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-red-600 font-medium">
            <span>Due</span>
            <span>₹{due.toFixed(2)}</span>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-black text-white rounded-lg p-3 font-medium"
        >
          {loading ? "Saving..." : "Record Purchase"}
        </button>
      </form>
    </div>
  );
}