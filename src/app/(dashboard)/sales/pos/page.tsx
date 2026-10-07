"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { createSalesInvoice } from "@/services/sales.service";
import { validateCoupon } from "@/services/coupon.service";
import { getMyActiveOrgId } from "@/lib/get-active-org-client";
import QuickAddCustomer from "@/components/quick-add-customer";
import { getPOSCache, setPOSCache, invalidatePOSCache } from "@/lib/pos-cache";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";

interface Product {
  id: string;
  name: string;
  sku: string;
  barcode: string | null;
  selling_price: number;
  dealer_price: number | null;
  stock: number;
  gst_rate: number;
  price_type: string;
}

interface Customer {
  id: string;
  name: string;
  pricing_tier: string;
}

interface CartItem {
  product_id: string;
  name: string;
  sku: string;
  quantity: number;
  unit_price: number;
  stock: number;
  gst_rate: number;
}

interface Cart {
  id: string;
  label: string;
  customerId: string;
  items: CartItem[];
  discount: number;
  paymentMethod: string;
  amountPaid: number;
  splitEnabled: boolean;
  splitMethod: string;
  splitAmount: number;
  couponCode: string;
  couponDiscount: number;
}

function createEmptyCart(cartNumber: number): Cart {
  return {
    id: crypto.randomUUID(),
    label: `Cart ${cartNumber}`,
    customerId: "",
    items: [],
    discount: 0,
    paymentMethod: "cash",
    amountPaid: 0,
    splitEnabled: false,
    splitMethod: "upi",
    splitAmount: 0,
    couponCode: "",
    couponDiscount: 0,
  };
}

function computeLineTax(items: CartItem[], subtotal: number, totalDiscount: number) {
  let tax = 0;
  for (const item of items) {
    const lineSubtotal = item.quantity * item.unit_price;
    const lineDiscountShare = subtotal > 0 ? totalDiscount * (lineSubtotal / subtotal) : 0;
    const lineTaxable = lineSubtotal - lineDiscountShare;
    tax += lineTaxable * (item.gst_rate / 100);
  }
  return tax;
}

export default function POSPage() {
  const router = useRouter();
  const supabase = createClient();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [orgId, setOrgId] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [carts, setCarts] = useState<Cart[]>([createEmptyCart(1)]);
  const [activeCartId, setActiveCartId] = useState<string>(carts[0].id);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(false);
  const [couponLoading, setCouponLoading] = useState(false);
  const [showQuickAdd, setShowQuickAdd] = useState(false);

  useEffect(() => {
    async function loadData() {
      const id = await getMyActiveOrgId(supabase);
      if (!id) return;
      setOrgId(id);

      const cached = getPOSCache(id);
      if (cached) {
        setProducts(cached.products);
        setCustomers(cached.customers);
        return;
      }

      const { data: productData } = await supabase
        .from("products")
        .select("id, name, sku, barcode, selling_price, dealer_price, stock, gst_rate, price_type")
        .eq("organization_id", id)
        .order("name");

      const { data: customerData } = await supabase
        .from("customers")
        .select("id, name, pricing_tier")
        .eq("organization_id", id)
        .order("name");

      setProducts(productData ?? []);
      setCustomers(customerData ?? []);
      setPOSCache(id, productData ?? [], customerData ?? []);
    }
    loadData();
  }, []);

  const activeCart = carts.find((c) => c.id === activeCartId) ?? carts[0];

  function updateActiveCart(changes: Partial<Cart>) {
    setCarts((prev) => prev.map((c) => (c.id === activeCart.id ? { ...c, ...changes } : c)));
  }

  function priceForProduct(product: Product) {
    const customer = customers.find((c) => c.id === activeCart.customerId);
    if (customer?.pricing_tier === "dealer" && product.dealer_price) return product.dealer_price;
    return product.selling_price;
  }

  function addProductToCart(product: Product) {
    const price = priceForProduct(product);
    const taxableUnitPrice = product.price_type === "inclusive" && product.gst_rate
      ? Math.round((price / (1 + product.gst_rate / 100)) * 100) / 100
      : price;

    const existing = activeCart.items.find((i) => i.product_id === product.id);
    if (existing) {
      updateActiveCart({
        items: activeCart.items.map((i) => i.product_id === product.id ? { ...i, quantity: i.quantity + 1 } : i),
      });
    } else {
      updateActiveCart({
        items: [...activeCart.items, {
          product_id: product.id, name: product.name, sku: product.sku,
          quantity: 1, unit_price: taxableUnitPrice, stock: product.stock,
          gst_rate: product.gst_rate ?? 18,
        }],
      });
    }
    setSearchTerm("");
    searchInputRef.current?.focus();
  }

  function updateItemQuantity(productId: string, quantity: number) {
    updateActiveCart({ items: activeCart.items.map((i) => i.product_id === productId ? { ...i, quantity } : i) });
  }

  function updateItemPrice(productId: string, unit_price: number) {
    updateActiveCart({ items: activeCart.items.map((i) => i.product_id === productId ? { ...i, unit_price } : i) });
  }

  function removeItem(productId: string) {
    updateActiveCart({ items: activeCart.items.filter((i) => i.product_id !== productId) });
  }

  function handleNewCart() {
    const cart = createEmptyCart(carts.length + 1);
    setCarts((prev) => [...prev, cart]);
    setActiveCartId(cart.id);
    setSearchTerm("");
  }

  function handleDeleteCart(cartId: string) {
    if (carts.length === 1) return;
    const remaining = carts.filter((c) => c.id !== cartId);
    setCarts(remaining);
    if (activeCartId === cartId) setActiveCartId(remaining[0].id);
  }

  function handleCustomerCreated(newCustomer: { id: string; name: string; phone?: string | null }) {
    setCustomers((prev) => [...prev, { id: newCustomer.id, name: newCustomer.name, pricing_tier: "retail" }]);
    updateActiveCart({ customerId: newCustomer.id });
    setShowQuickAdd(false);
    invalidatePOSCache();
  }

  const filteredProducts = searchTerm.trim() === "" ? [] : products.filter((p) =>
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (p.barcode && p.barcode.toLowerCase() === searchTerm.toLowerCase())
  );

  function handleSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const trimmed = searchTerm.trim();
    if (!trimmed) return;
    const exactBarcodeMatch = products.find((p) => p.barcode && p.barcode.toLowerCase() === trimmed.toLowerCase());
    if (exactBarcodeMatch) { addProductToCart(exactBarcodeMatch); return; }
    if (filteredProducts.length === 1) addProductToCart(filteredProducts[0]);
  }

  async function handleApplyCoupon() {
    if (!orgId || !activeCart.couponCode.trim()) {
      toast.error("Enter a coupon code first.");
      return;
    }
    setCouponLoading(true);
    const result = await validateCoupon(supabase, orgId, activeCart.couponCode.trim(), subtotal);
    setCouponLoading(false);
    if (!result.valid) {
      toast.error(result.message);
      updateActiveCart({ couponDiscount: 0 });
      return;
    }
    updateActiveCart({ couponDiscount: result.discount });
    toast.success(result.message);
  }

  const subtotal = activeCart.items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  const totalDiscount = activeCart.discount + activeCart.couponDiscount;
  const afterDiscount = subtotal - totalDiscount;
  const tax = computeLineTax(activeCart.items, subtotal, totalDiscount);
  const total = afterDiscount + tax;
  const totalPaidAcrossMethods = activeCart.amountPaid + (activeCart.splitEnabled ? activeCart.splitAmount : 0);
  const due = total - totalPaidAcrossMethods;

  async function handleCompleteSale() {
    if (!orgId) { toast.error("No organization found."); return; }
    if (activeCart.items.length === 0) { toast.error("Cart is empty."); return; }
    if (activeCart.splitEnabled && totalPaidAcrossMethods > total) {
      toast.error("The two payment amounts add up to more than the total.");
      return;
    }

    if (activeCart.customerId && due > 0) {
      const { data: customer } = await supabase
        .from("customers")
        .select("credit_limit, pending_amount")
        .eq("id", activeCart.customerId)
        .single();

      if (customer && customer.credit_limit > 0) {
        const projectedPending = (customer.pending_amount ?? 0) + due;
        if (projectedPending > customer.credit_limit) {
          toast.error(`This sale would exceed the customer's credit limit (₹${customer.credit_limit}). Current pending: ₹${customer.pending_amount}.`);
          return;
        }
      }
    }

    setLoading(true);
    try {
      const invoice = await createSalesInvoice(supabase, {
        organizationId: orgId,
        customerId: activeCart.customerId || undefined,
        items: activeCart.items.map((i) => ({ product_id: i.product_id, quantity: i.quantity, unit_price: i.unit_price })),
        discount: totalDiscount,
        paymentMethod: activeCart.paymentMethod,
        amountPaid: activeCart.amountPaid,
        idempotencyKey: activeCart.id,
      });

      if (activeCart.splitEnabled && activeCart.splitAmount > 0) {
        await supabase.rpc("record_sale_payment", {
          p_invoice_id: invoice.id,
          p_amount: activeCart.splitAmount,
          p_payment_method: activeCart.splitMethod,
        });
      }

      invalidatePOSCache();

      if (carts.length === 1) {
        const freshCart = createEmptyCart(1);
        setCarts([freshCart]);
        setActiveCartId(freshCart.id);
      } else {
        const remaining = carts.filter((c) => c.id !== activeCart.id);
        setCarts(remaining);
        setActiveCartId(remaining[0].id);
      }

      toast.success("Sale completed.");
      router.push(`/receipt/${invoice.id}`);
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-foreground">Point of Sale</h1>
          <p className="text-muted-foreground text-xs">Scan or search products to build a sale — GST is calculated automatically per product</p>
        </div>
      </div>

      <div className="flex gap-1.5 flex-wrap items-center">
        {carts.map((c) => (
          <button
            key={c.id}
            onClick={() => setActiveCartId(c.id)}
            className={c.id === activeCart.id
              ? "bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium flex items-center gap-2"
              : "bg-card border border-border rounded-md px-3 py-1.5 text-xs font-medium flex items-center gap-2 text-foreground"}
          >
            {c.label} ({c.items.length})
            {carts.length > 1 && (
              <span onClick={(e) => { e.stopPropagation(); handleDeleteCart(c.id); }} className="text-[10px] opacity-60 hover:opacity-100">✕</span>
            )}
          </button>
        ))}
        <button onClick={handleNewCart} className="border border-dashed border-border rounded-md px-3 py-1.5 text-xs font-medium text-muted-foreground">
          + New Cart
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2 space-y-3">
          <div className="bg-card border border-border rounded-lg p-3">
            <input
              ref={searchInputRef}
              autoFocus
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Scan barcode or search product name / SKU..."
              className="w-full border border-border bg-background text-foreground rounded-md p-2.5 text-sm"
            />
            {filteredProducts.length > 0 && (
              <div className="mt-2 border border-border rounded-md divide-y divide-border max-h-56 overflow-y-auto">
                {filteredProducts.map((p) => (
                  <button key={p.id} onClick={() => addProductToCart(p)} className="w-full text-left p-2 hover:bg-muted flex justify-between text-xs">
                    <span className="text-foreground">{p.name} <span className="text-muted-foreground">({p.sku})</span></span>
                    <span className="text-muted-foreground">₹{priceForProduct(p)}{p.price_type === "inclusive" ? " (incl. GST)" : ""} • GST {p.gst_rate}% • stock: {p.stock}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="bg-card border border-border rounded-lg overflow-hidden">
            {activeCart.items.length === 0 ? (
              <p className="p-6 text-muted-foreground text-xs text-center">Cart is empty. Search or scan a product above.</p>
            ) : (
              <table className="w-full text-xs">
                <thead className="bg-muted text-left">
                  <tr>
                    <th className="p-3">Product</th>
                    <th className="p-3">Qty</th>
                    <th className="p-3">Price</th>
                    <th className="p-3">GST</th>
                    <th className="p-3">Total</th>
                    <th className="p-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {activeCart.items.map((item) => (
                    <tr key={item.product_id} className="border-t border-border">
                      <td className="p-3 font-medium text-foreground">
                        {item.name}
                        <div className="text-[10px] text-muted-foreground">{item.sku}</div>
                      </td>
                      <td className="p-3">
                        <input type="number" min="1" value={item.quantity} onChange={(e) => updateItemQuantity(item.product_id, Math.max(1, Number(e.target.value)))} className="w-14 border border-border bg-background rounded p-1 text-xs" />
                        {item.quantity > item.stock && <div className="text-[10px] text-red-600">exceeds stock ({item.stock})</div>}
                      </td>
                      <td className="p-3">
                        <input type="number" step="0.01" value={item.unit_price} onChange={(e) => updateItemPrice(item.product_id, Number(e.target.value))} className="w-20 border border-border bg-background rounded p-1 text-xs" />
                      </td>
                      <td className="p-3 text-muted-foreground">{item.gst_rate}%</td>
                      <td className="p-3 text-foreground">₹{(item.quantity * item.unit_price).toFixed(2)}</td>
                      <td className="p-3">
                        <button onClick={() => removeItem(item.product_id)} className="text-red-600 text-[10px]">Remove</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="space-y-3">
          <div className="bg-card border border-border rounded-lg p-3 space-y-2.5">
            <div>
              <label className="text-xs font-medium block mb-1 text-foreground">Customer</label>
              <select value={activeCart.customerId} onChange={(e) => updateActiveCart({ customerId: e.target.value })} className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs mb-1.5">
                <option value="">Walk-in Customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} {c.pricing_tier === "dealer" ? "(Dealer)" : ""}</option>
                ))}
              </select>
              {orgId && (
                showQuickAdd ? (
                  <QuickAddCustomer organizationId={orgId} onCreated={handleCustomerCreated} />
                ) : (
                  <button type="button" onClick={() => setShowQuickAdd(true)} className="w-full flex items-center justify-center gap-1.5 border border-dashed border-border rounded-md p-2 text-xs text-muted-foreground hover:text-foreground hover:border-foreground">
                    + New customer
                  </button>
                )
              )}
            </div>

            <div>
              <label className="text-xs font-medium block mb-1 text-foreground">Coupon Code</label>
              <div className="flex gap-2">
                <input
                  value={activeCart.couponCode}
                  onChange={(e) => updateActiveCart({ couponCode: e.target.value, couponDiscount: 0 })}
                  placeholder="Enter code"
                  className="flex-1 border border-border bg-background text-foreground rounded-md p-2 text-xs uppercase"
                />
                <button type="button" onClick={handleApplyCoupon} disabled={couponLoading} className="border border-border rounded-md px-2.5 py-1 text-xs font-medium text-foreground">
                  {couponLoading ? "..." : "Apply"}
                </button>
              </div>
              {activeCart.couponDiscount > 0 && <p className="text-[10px] text-green-600 mt-1">Coupon discount: ₹{activeCart.couponDiscount.toFixed(2)}</p>}
            </div>

            <div>
              <label className="text-xs font-medium block mb-1 text-foreground">Discount (₹)</label>
              <input type="number" step="0.01" value={activeCart.discount} onChange={(e) => updateActiveCart({ discount: Number(e.target.value) })} className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
            </div>

            <div>
              <label className="text-xs font-medium block mb-1 text-foreground">Payment Method</label>
              <select value={activeCart.paymentMethod} onChange={(e) => updateActiveCart({ paymentMethod: e.target.value })} className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs">
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="credit">Credit</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-medium block mb-1 text-foreground">Amount Paid (₹)</label>
              <input type="number" step="0.01" value={activeCart.amountPaid} onChange={(e) => updateActiveCart({ amountPaid: Number(e.target.value) })} className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
              <button type="button" onClick={() => updateActiveCart({ amountPaid: total })} className="text-[10px] text-brand mt-1">
                Pay full amount (₹{total.toFixed(2)})
              </button>
            </div>

            <label className="flex items-center gap-1.5 text-xs text-foreground">
              <input type="checkbox" checked={activeCart.splitEnabled} onChange={(e) => updateActiveCart({ splitEnabled: e.target.checked })} />
              Split across two payment methods
            </label>

            {activeCart.splitEnabled && (
              <div className="grid grid-cols-2 gap-2 pl-1">
                <select value={activeCart.splitMethod} onChange={(e) => updateActiveCart({ splitMethod: e.target.value })} className="border border-border bg-background text-foreground rounded-md p-2 text-xs">
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="card">Card</option>
                </select>
                <input type="number" step="0.01" value={activeCart.splitAmount} onChange={(e) => updateActiveCart({ splitAmount: Number(e.target.value) })} placeholder="Amount" className="border border-border bg-background text-foreground rounded-md p-2 text-xs" />
              </div>
            )}
          </div>

          <div className="bg-card border border-border rounded-lg p-3 space-y-1 text-xs">
            <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span className="text-foreground">₹{subtotal.toFixed(2)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Discount</span><span className="text-foreground">-₹{activeCart.discount.toFixed(2)}</span></div>
            {activeCart.couponDiscount > 0 && <div className="flex justify-between"><span className="text-muted-foreground">Coupon</span><span className="text-foreground">-₹{activeCart.couponDiscount.toFixed(2)}</span></div>}
            <div className="flex justify-between"><span className="text-muted-foreground">GST (auto, per product)</span><span className="text-foreground">+₹{tax.toFixed(2)}</span></div>
            <div className="flex justify-between font-semibold text-base border-t border-border pt-2 mt-2 text-foreground"><span>Total</span><span>₹{total.toFixed(2)}</span></div>
            <div className="flex justify-between text-red-600 font-medium"><span>Due</span><span>₹{due.toFixed(2)}</span></div>
          </div>

          <button onClick={handleCompleteSale} disabled={loading} className="w-full bg-brand text-brand-foreground rounded-lg p-4 font-semibold text-lg">
            {loading ? "Processing..." : "Complete Sale"}
          </button>
        </div>
      </div>
    </div>
  );
}