"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { validateCoupon } from "@/services/coupon.service";
import { getMyShop } from "@/lib/get-active-org-client";
import QuickAddCustomer from "@/components/quick-add-customer";
import { getPOSCache, setPOSCache, invalidatePOSCache } from "@/lib/pos-cache";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import { computeInclusiveTotals, formatMoney, roundMoney } from "@/lib/money";
import { fetchAll } from "@/lib/fetch-all";
import { createCustomer } from "@/services/customer.service";
import { rememberBillNumber, showNumber, whatsappNumber } from "@/lib/whatsapp";
import UpiQr from "@/components/upi-qr";
import CounterScreenDialog from "@/components/counter-screen-dialog";
import { useCounterScreen } from "@/components/use-counter-screen";
import { showExact, upiLink } from "@/lib/upi";
import { canAccess } from "@/lib/permissions";
import { isNetworkProblem, isOnline, markOffline, useOnline, within } from "@/lib/connection";
import { addBill, getSnapshot, listBills, saveSnapshot, useWaitingBills, type ShopInfo } from "@/lib/offline-store";
import { offlineProblem, waitingDue, waitingQuantities, type OfflineBill } from "@/lib/offline-bill";
import { UPLOADED_EVENT } from "@/components/offline-setup";
import OfflineSlip from "@/components/offline-slip";
import WaitingBills from "@/components/waiting-bills";

interface Product {
  id: string;
  name: string;
  sku: string;
  barcode: string | null;
  selling_price: number;
  dealer_price: number | null;
  stock: number;
  gst_rate: number;
}

interface Customer {
  id: string;
  name: string;
  phone?: string | null;
  pricing_tier: string;
  credit_limit?: number | null;
  pending_amount?: number | null;
}

interface CartItem {
  product_id: string;
  name: string;
  sku: string;
  quantity: number;
  list_price: number; // selling price, GST included
  gst_rate: number;
  stock: number;
}

interface Cart {
  id: string;
  label: string;
  customerId: string;
  phone: string; // WhatsApp number for the bill
  newName: string; // name for a number that is not saved yet
  pickedByPhone: boolean; // the customer was found from the number, not chosen from the list
  items: CartItem[];
  discountEnabled: boolean;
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
    phone: "",
    newName: "",
    pickedByPhone: false,
    items: [],
    discountEnabled: false,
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

export default function POSPage() {
  const supabase = createClient();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [orgId, setOrgId] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [shop, setShop] = useState<ShopInfo | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [carts, setCarts] = useState<Cart[]>([createEmptyCart(1)]);
  const [activeCartId, setActiveCartId] = useState<string>(carts[0].id);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(false);
  const [couponLoading, setCouponLoading] = useState(false);
  const [showQuickAdd, setShowQuickAdd] = useState(false);

  // billing without internet
  const online = useOnline();
  const waiting = useWaitingBills();
  const waitingHere = waiting.filter((b) => b.orgId === orgId);
  const [takenAt, setTakenAt] = useState<number | null>(null); // when the product and customer lists were last loaded
  const [slip, setSlip] = useState<OfflineBill | null>(null);
  const [sellAnyway, setSellAnyway] = useState<string | null>(null); // cart that may go over the stock shown here
  const shopRef = useRef<{ orgId: string; userName: string | null } | null>(null);

  // New lists arrived: items already in a cart follow the new price (unless it was typed by hand) and stock.
  const productsRef = useRef<Product[]>([]);
  const showLists = useCallback((nextProducts: Product[], nextCustomers: Customer[], at: number) => {
    const before = new Map(productsRef.current.map((p) => [p.id, p]));
    const now = new Map(nextProducts.map((p) => [p.id, p]));
    productsRef.current = nextProducts;
    setProducts(nextProducts);
    setCustomers(nextCustomers);
    setTakenAt(at);
    setCarts((prev) => prev.every((c) => c.items.length === 0) ? prev : prev.map((c) => ({
      ...c,
      items: c.items.map((i) => {
        const o = before.get(i.product_id);
        const n = now.get(i.product_id);
        if (!o || !n) return i;
        const price = i.list_price === Number(o.selling_price) ? Number(n.selling_price)
          : o.dealer_price && i.list_price === Number(o.dealer_price) ? Number(n.dealer_price ?? n.selling_price) : i.list_price;
        return { ...i, list_price: price, stock: n.stock, gst_rate: Number(n.gst_rate ?? 18) };
      }),
    })));
  }, []);

  // Read every product and customer, page by page (one request returns at most 1000 rows), and keep a copy
  // on this computer for when the internet is off. Bills still waiting here already took their stock.
  const loadLists = useCallback(async (id: string) => {
    const [productData, customerData, { data: shopData }] = await Promise.all([
      fetchAll<any>((from, to) =>
        supabase
          .from("products")
          .select("id, name, sku, barcode, selling_price, dealer_price, stock, gst_rate")
          .eq("organization_id", id)
          .order("name")
          .order("id")
          .range(from, to)
      ),
      fetchAll<any>((from, to) =>
        supabase
          .from("customers")
          .select("id, name, phone, pricing_tier, credit_limit, pending_amount")
          .eq("organization_id", id)
          .order("name")
          .order("id")
          .range(from, to)
      ),
      supabase.from("organizations").select("name, upi_id, address, phone").eq("id", id).maybeSingle(),
    ]);
    const sold = waitingQuantities((await listBills()).filter((b) => b.orgId === id));
    const ready = sold.size ? productData.map((p) => (sold.has(p.id) ? { ...p, stock: p.stock - sold.get(p.id)! } : p)) : productData;
    const at = Date.now();
    showLists(ready, customerData, at);
    setPOSCache(id, ready, customerData);
    if (shopData) {
      setShop(shopData as ShopInfo);
      void saveSnapshot({ orgId: id, takenAt: at, products: ready, customers: customerData, shop: shopData as ShopInfo });
    }
  }, []);

  useEffect(() => {
    let left = false;
    async function loadData() {
      const mine = await getMyShop(supabase);
      if (!mine) return;
      const id = mine.orgId;
      shopRef.current = { orgId: id, userName: mine.userName ?? null };
      setOrgId(id);
      setRole(mine.role);

      // the copy on this computer shows at once; the newest lists follow a moment later
      const kept = await getSnapshot(id);
      if (left) return;
      const cached = getPOSCache(id);
      if (kept) { showLists(kept.products, kept.customers, kept.takenAt); setShop(kept.shop); }
      if (cached && kept) { showLists(cached.products, cached.customers, Date.now()); return; }
      if (!isOnline()) {
        if (!kept) toast.error("No internet, and this computer has no saved product list yet. Open billing once with internet.");
        return;
      }
      try {
        await loadLists(id);
      } catch (err) {
        if (isNetworkProblem(err)) { markOffline(); if (kept) return; }
        console.error("Could not load the product list:", err);
        toast.error("Could not load all products. Please refresh the page.");
      }
    }
    loadData();
    // after waiting bills are uploaded, stock and dues have changed
    const again = () => { invalidatePOSCache(); if (shopRef.current) loadLists(shopRef.current.orgId).catch(() => {}); };
    window.addEventListener(UPLOADED_EVENT, again);
    return () => { left = true; window.removeEventListener(UPLOADED_EVENT, again); };
  }, []);

  const activeCart = carts.find((c) => c.id === activeCartId) ?? carts[0];

  function updateActiveCart(changes: Partial<Cart>) {
    setCarts((prev) => prev.map((c) => (c.id === activeCart.id ? { ...c, ...changes } : c)));
  }

  function priceForProduct(product: Product) {
    const customer = customers.find((c) => c.id === activeCart.customerId);
    if (customer?.pricing_tier === "dealer" && product.dealer_price) return Number(product.dealer_price);
    return Number(product.selling_price);
  }

  function addProductToCart(product: Product) {
    const existing = activeCart.items.find((i) => i.product_id === product.id);
    if (existing) {
      updateActiveCart({
        items: activeCart.items.map((i) => i.product_id === product.id ? { ...i, quantity: i.quantity + 1 } : i),
      });
    } else {
      updateActiveCart({
        items: [...activeCart.items, {
          product_id: product.id, name: product.name, sku: product.sku,
          quantity: 1, list_price: priceForProduct(product),
          gst_rate: Number(product.gst_rate ?? 18), stock: product.stock,
        }],
      });
    }
    setSearchTerm("");
    searchInputRef.current?.focus();
  }

  function updateItemQuantity(productId: string, quantity: number) {
    updateActiveCart({ items: activeCart.items.map((i) => i.product_id === productId ? { ...i, quantity } : i) });
  }

  function updateItemPrice(productId: string, list_price: number) {
    updateActiveCart({ items: activeCart.items.map((i) => i.product_id === productId ? { ...i, list_price } : i) });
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
    setCustomers((prev) => [...prev, { id: newCustomer.id, name: newCustomer.name, phone: newCustomer.phone, pricing_tier: "retail" }]);
    updateActiveCart({ customerId: newCustomer.id, pickedByPhone: false, phone: showNumber(whatsappNumber(newCustomer.phone)) || activeCart.phone });
    setShowQuickAdd(false);
    invalidatePOSCache();
  }

  const billNumber = whatsappNumber(activeCart.phone);
  const pickedCustomer = customers.find((c) => c.id === activeCart.customerId);
  const sameNumber = billNumber ? customers.filter((c) => whatsappNumber(c.phone) === billNumber) : [];

  function handleCustomerChange(customerId: string) {
    const customer = customers.find((c) => c.id === customerId);
    updateActiveCart({ customerId, pickedByPhone: false, newName: "", phone: showNumber(whatsappNumber(customer?.phone)) });
  }

  // A saved customer's number picks that customer. If the number is then corrected, the customer is dropped again.
  function handlePhoneChange(phone: string) {
    const number = whatsappNumber(phone);
    if (activeCart.customerId && !activeCart.pickedByPhone) { updateActiveCart({ phone }); return; }
    const found = number ? customers.filter((c) => whatsappNumber(c.phone) === number) : [];
    updateActiveCart({ phone, customerId: found.length === 1 ? found[0].id : "", pickedByPhone: found.length === 1 });
  }

  // Search the catalogue already in the browser (instant for scanning, no server work).
  // Only the best 50 are drawn, so a one-letter search can't freeze the screen on a big catalogue.
  const SEARCH_LIMIT = 50;
  const term = searchTerm.trim().toLowerCase();
  let matchCount = 0;
  const filteredProducts: Product[] = [];
  if (term) {
    const exact: Product[] = [];
    const starts: Product[] = [];
    const contains: Product[] = [];
    for (const p of products) {
      const name = p.name.toLowerCase();
      const sku = (p.sku ?? "").toLowerCase();
      const code = (p.barcode ?? "").toLowerCase();
      if (code === term || sku === term) exact.push(p);
      else if (name.startsWith(term) || sku.startsWith(term)) starts.push(p);
      else if (name.includes(term) || sku.includes(term)) contains.push(p);
    }
    matchCount = exact.length + starts.length + contains.length;
    filteredProducts.push(...[...exact, ...starts, ...contains].slice(0, SEARCH_LIMIT));
  }

  function handleSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const trimmed = searchTerm.trim();
    if (!trimmed) return;
    const exactBarcodeMatch = products.find((p) => p.barcode && p.barcode.toLowerCase() === trimmed.toLowerCase());
    if (exactBarcodeMatch) { addProductToCart(exactBarcodeMatch); return; }
    if (filteredProducts.length === 1) addProductToCart(filteredProducts[0]);
  }

  const manualDiscount = activeCart.discountEnabled ? activeCart.discount : 0;
  const totals = computeInclusiveTotals(
    activeCart.items.map((i) => ({ amount: i.quantity * i.list_price, gstRate: i.gst_rate })),
    manualDiscount + activeCart.couponDiscount
  );
  const paidNow = roundMoney(activeCart.amountPaid) + (activeCart.splitEnabled ? roundMoney(activeCart.splitAmount) : 0);
  const due = totals.total - paidNow;

  // the part of this bill that is paid by UPI: exactly what will be saved as the UPI payment
  const upiAmount = (activeCart.paymentMethod === "upi" ? roundMoney(activeCart.amountPaid) : 0)
    + (activeCart.splitEnabled && activeCart.splitMethod === "upi" ? roundMoney(activeCart.splitAmount) : 0);
  const usesUpi = activeCart.paymentMethod === "upi" || (activeCart.splitEnabled && activeCart.splitMethod === "upi");

  const showQr = usesUpi && !!shop?.upi_id && activeCart.items.length > 0 && upiAmount > 0 && paidNow <= totals.total;
  const counter = useCounterScreen(orgId, showQr ? upiAmount : null);

  function makeRemainingDiscount() {
    if (paidNow <= 0 || due <= 0) return;
    updateActiveCart({ discountEnabled: true, discount: roundMoney(activeCart.discount + due) });
  }

  async function handleApplyCoupon() {
    if (!isOnline()) { toast.info("Coupons need the internet. You can give a billing discount instead."); return; }
    if (!orgId || !activeCart.couponCode.trim()) {
      toast.error("Enter a coupon code first.");
      return;
    }
    setCouponLoading(true);
    const result = await validateCoupon(supabase, orgId, activeCart.couponCode.trim(), totals.gross);
    setCouponLoading(false);
    if (!result.valid) {
      toast.error(result.message);
      updateActiveCart({ couponDiscount: 0 });
      return;
    }
    updateActiveCart({ couponDiscount: roundMoney(result.discount) });
    toast.success(result.message);
  }

  async function handleCompleteSale() {
    if (loading) return;
    if (!orgId) { toast.error("No organization found."); return; }
    if (activeCart.items.length === 0) { toast.error("Cart is empty."); return; }
    if (totals.discountTooHigh) { toast.error("The discount is more than the bill amount."); return; }
    if (paidNow > totals.total) {
      toast.error("The amount paid is more than the bill total.");
      return;
    }
    if (activeCart.phone.trim() && !billNumber) { toast.error("Check the WhatsApp number. It should be a 10-digit mobile number."); return; }

    setLoading(true);
    try {
      if (activeCart.customerId && due > 0 && !(await withinCreditLimit(activeCart.customerId))) return;
      if (isOnline()) {
        const invoiceId = await sellOnline();
        if (invoiceId) {
          invalidatePOSCache();
          rememberBillNumber(invoiceId, billNumber);
          await counter.thanks();
          closeCart();
          toast.success("Sale completed.");
          // full page load: the bill is a separate printable page outside the app layout
          window.location.assign(`/receipt/${invoiceId}`);
          return;
        }
      }
      await sellOffline();
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  function closeCart() {
    const remaining = carts.filter((c) => c.id !== activeCart.id);
    const next = remaining.length ? remaining : [createEmptyCart(1)];
    setCarts(next);
    setActiveCartId(next[0].id);
    setSearchTerm("");
  }

  async function withinCreditLimit(customerId: string): Promise<boolean> {
    let customer: { credit_limit?: number | null; pending_amount?: number | null } | null = null;
    if (isOnline()) {
      try {
        const { data, error, status } = await within(supabase.from("customers").select("credit_limit, pending_amount").eq("id", customerId).single(), 8000);
        if (error && isNetworkProblem(error, status)) markOffline();
        customer = data;
      } catch (err) {
        if (isNetworkProblem(err)) markOffline();
      }
    }
    if (!isOnline()) {
      // the last known due, plus what is owed on bills still waiting on this computer
      const c = customers.find((x) => x.id === customerId);
      customer = c ? { credit_limit: c.credit_limit, pending_amount: Number(c.pending_amount ?? 0) + waitingDue(waitingHere, customerId) } : null;
    }
    const limit = Number(customer?.credit_limit ?? 0);
    const pending = Number(customer?.pending_amount ?? 0);
    if (limit > 0 && pending + due > limit) {
      toast.error(`This sale would exceed the customer's credit limit (${formatMoney(limit)}). Current pending: ${formatMoney(pending)}.`);
      return false;
    }
    return true;
  }

  // Returns the bill's id, or null when the internet failed: then the same cart is kept on this computer.
  // The cart's id goes with it, so if the database did save the sale, the upload finds it and does not repeat it.
  async function sellOnline(): Promise<string | null> {
    try {
      let customerId = activeCart.customerId;
      if (!customerId && billNumber && sameNumber.length === 0) {
        // save the new number as a customer; if that fails, the sale still goes through as a walk-in
        const name = activeCart.newName.trim() || showNumber(billNumber);
        const { data: saved, error: saveError } = await within(createCustomer({ organization_id: orgId!, name, phone: billNumber.slice(2) }), 8000);
        if (saved) {
          customerId = saved.id;
          setCustomers((prev) => [...prev, { id: saved.id, name, phone: billNumber.slice(2), pricing_tier: "retail" }]);
          updateActiveCart({ customerId: saved.id, pickedByPhone: true }); // a second try must not save the customer twice
        } else if (isNetworkProblem(saveError)) { markOffline(); return null; }
        else console.error("Customer not saved:", saveError?.message);
      } else if (pickedCustomer && billNumber && !pickedCustomer.phone?.trim()) {
        // employees may not change customers; then the number is used for this bill only
        await within(supabase.from("customers").update({ phone: billNumber.slice(2) }).eq("id", pickedCustomer.id), 8000);
      }

      const { data: invoiceId, error, status } = await within(supabase.rpc("complete_sale", {
        p_organization_id: orgId,
        p_customer_id: customerId || null,
        p_items: activeCart.items.map((i) => ({ product_id: i.product_id, quantity: i.quantity, unit_price: i.list_price })),
        p_discount: totals.discount,
        p_payment_method: activeCart.paymentMethod,
        p_amount_paid: roundMoney(activeCart.amountPaid),
        p_idempotency_key: activeCart.id,
        p_override_tax_percent: null,
      }), 10000); // no answer in 10 seconds: keep the bill here instead; the upload finds it if it was saved after all
      if (error) {
        if (isNetworkProblem(error, status)) { markOffline(); return null; }
        throw error;
      }

      if (activeCart.splitEnabled && roundMoney(activeCart.splitAmount) > 0) {
        const { error: splitError, status: splitStatus } = await within(supabase.rpc("record_sale_payment", {
          p_invoice_id: invoiceId,
          p_amount: roundMoney(activeCart.splitAmount),
          p_payment_method: activeCart.splitMethod,
        }), 10000);
        if (splitError && isNetworkProblem(splitError, splitStatus)) { markOffline(); return null; } // the upload adds the second payment
        if (splitError) toast.error("The sale was saved, but the second payment could not be recorded. Record it from Sales → Pay.");
      }
      return invoiceId as string;
    } catch (err) {
      if (!isNetworkProblem(err)) throw err;
      markOffline();
      return null;
    }
  }

  async function sellOffline() {
    const isNew = !activeCart.customerId && !!billNumber && sameNumber.length === 0;
    const typed = activeCart.newName.trim();
    const split = activeCart.splitEnabled && roundMoney(activeCart.splitAmount) > 0 ? { method: activeCart.splitMethod, amount: roundMoney(activeCart.splitAmount) } : null;
    const base = {
      total: totals.total,
      amountPaid: roundMoney(activeCart.amountPaid),
      split,
      customerId: activeCart.customerId || null,
      // on credit the real name is needed; for a paid bill the number is enough
      newCustomer: isNew ? { name: typed || (due > 0 ? "" : showNumber(billNumber)), phone: billNumber.slice(2) } : null,
    };
    const problem = offlineProblem(base);
    if (problem) { toast.error(problem); return; }

    const over = activeCart.items.filter((i) => i.quantity > i.stock);
    if (over.length > 0 && sellAnyway !== activeCart.id) {
      setSellAnyway(activeCart.id);
      toast.warning(`${over.map((i) => `${i.name}: only ${i.stock} in stock here`).join(", ")}. If you do have it, press Complete Sale again. The owner must then correct the stock.`, { duration: 10000 });
      return;
    }

    let saved: OfflineBill;
    try {
      saved = await addBill({
        ...base,
        id: activeCart.id,
        orgId: orgId!,
        madeAt: new Date().toISOString(),
        madeBy: shopRef.current?.userName ?? null,
        customerName: pickedCustomer?.name ?? null,
        phone: billNumber,
        items: activeCart.items.map((i) => ({ product_id: i.product_id, name: i.name, quantity: i.quantity, unit_price: i.list_price })),
        gross: totals.gross,
        discount: totals.discount,
        paymentMethod: activeCart.paymentMethod,
        shop: { name: shop?.name ?? "", address: shop?.address ?? null, phone: shop?.phone ?? null },
      });
    } catch (err) {
      console.error("Offline bill not saved:", err);
      toast.error("This computer could not keep the bill (its storage is full or blocked). Write this sale on paper and bill it when the internet is back.", { duration: 20000 });
      return;
    }

    // the next bills on this computer already know about this one
    const sold = waitingQuantities([saved]);
    const less = products.map((p) => (sold.has(p.id) ? { ...p, stock: p.stock - sold.get(p.id)! } : p));
    showLists(less, customers, takenAt ?? Date.now());
    invalidatePOSCache();
    if (orgId && shop) void saveSnapshot({ orgId, takenAt: takenAt ?? Date.now(), products: less, customers, shop });
    closeCart();
    setSellAnyway(null);
    setSlip(saved);
  }

  const field = "w-full border border-border bg-background text-foreground rounded-md p-2 text-xs";

  return (
    <>
    {slip && <OfflineSlip bill={slip} onClose={() => { setSlip(null); searchInputRef.current?.focus(); }} closeLabel="New bill" />}
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-foreground">Point of Sale</h1>
          <p className="text-muted-foreground text-xs">Prices include GST. The GST inside each bill is worked out automatically in whole rupees.</p>
        </div>
        {orgId && shop && <CounterScreenDialog orgId={orgId} screenId={counter.screenId} onChoose={counter.choose} hasUpi={!!shop.upi_id} />}
      </div>

      <WaitingBills bills={waitingHere} />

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
        <div className="lg:col-span-2 space-y-3 min-w-0">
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
                {matchCount > filteredProducts.length && (
                  <p className="p-2 text-[11px] text-muted-foreground">Showing {filteredProducts.length} of {matchCount} matches. Type more letters, or scan the barcode.</p>
                )}
                {filteredProducts.map((p) => (
                  <button key={p.id} onClick={() => addProductToCart(p)} className="w-full text-left p-2 hover:bg-muted flex flex-col sm:flex-row sm:justify-between gap-0.5 text-xs">
                    <span className="text-foreground">{p.name} <span className="text-muted-foreground">({p.sku})</span></span>
                    <span className="text-muted-foreground">{formatMoney(priceForProduct(p))} incl. GST • stock {p.stock}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="bg-card border border-border rounded-lg overflow-hidden">
            {activeCart.items.length === 0 ? (
              <p className="p-6 text-muted-foreground text-xs text-center">Cart is empty. Search or scan a product above.</p>
            ) : (
              <div className="divide-y divide-border">
                {activeCart.items.map((item) => (
                  <div key={item.product_id} className="p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-foreground truncate">{item.name}</p>
                        <p className="text-[10px] text-muted-foreground">{item.sku} • GST {item.gst_rate}% included</p>
                      </div>
                      <button onClick={() => removeItem(item.product_id)} className="text-red-600 text-[10px]">Remove</button>
                    </div>
                    <div className="grid grid-cols-3 gap-2 items-end">
                      <label className="text-[10px] text-muted-foreground">Qty
                        <input type="number" min="1" value={item.quantity} onChange={(e) => updateItemQuantity(item.product_id, Math.max(1, Math.round(Number(e.target.value))))} className={field} />
                      </label>
                      <label className="text-[10px] text-muted-foreground">Rate (incl. GST)
                        <input type="number" min="0" value={item.list_price} onChange={(e) => updateItemPrice(item.product_id, Number(e.target.value))} className={field} />
                      </label>
                      <div className="text-right">
                        <p className="text-[10px] text-muted-foreground">Amount</p>
                        <p className="text-sm font-medium text-foreground">{formatMoney(item.quantity * item.list_price)}</p>
                      </div>
                    </div>
                    {item.quantity > item.stock && <p className="text-[10px] text-red-600">Exceeds stock ({item.stock})</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-3">
          <div className="bg-card border border-border rounded-lg p-3 space-y-2.5">
            <div>
              <label className="text-xs font-medium block mb-1 text-foreground">Customer</label>
              <select value={activeCart.customerId} onChange={(e) => handleCustomerChange(e.target.value)} className={`${field} mb-1.5`}>
                <option value="">Walk-in Customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} {c.pricing_tier === "dealer" ? "(Dealer)" : ""}</option>
                ))}
              </select>
              {!online && pickedCustomer && canAccess(role, "Customers") && takenAt && (
                <p className="text-[10px] text-muted-foreground mb-1.5">
                  Old due as of {new Date(takenAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}: {formatMoney(Number(pickedCustomer.pending_amount ?? 0) + waitingDue(waitingHere, pickedCustomer.id))}. It may have changed since.
                </p>
              )}
              {!online ? (
                <p className="text-[10px] text-muted-foreground">New customer without internet: type the number and name below.</p>
              ) : orgId && (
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
              <label className="text-xs font-medium block text-foreground">Customer WhatsApp number (optional)
                <input type="tel" inputMode="tel" autoComplete="off" value={activeCart.phone} onChange={(e) => handlePhoneChange(e.target.value)} placeholder="98765 43210" className={`${field} mt-1 font-normal`} />
              </label>
              {billNumber && !activeCart.customerId && sameNumber.length === 0 && (
                <input value={activeCart.newName} onChange={(e) => updateActiveCart({ newName: e.target.value })} placeholder={!online && due > 0 ? "Customer name (needed)" : "Customer name (optional)"} aria-label="Customer name" className={`${field} mt-1.5`} />
              )}
              <p className="text-[10px] text-muted-foreground mt-1">
                {!billNumber ? "To send the bill after the sale."
                  : activeCart.pickedByPhone && pickedCustomer ? `Saved customer: ${pickedCustomer.name}.`
                  : sameNumber.length > 1 && !activeCart.customerId ? `${sameNumber.length} customers have this number. Choose one above, or continue as walk-in.`
                  : !activeCart.customerId ? "New number. Saved as a customer with this sale."
                  : pickedCustomer?.phone?.trim() && whatsappNumber(pickedCustomer.phone) !== billNumber ? "Used for this bill only. The saved number does not change."
                  : "The bill can be sent to this number after the sale."}
              </p>
            </div>

            <div>
              <label className="text-xs font-medium block mb-1 text-foreground">Coupon Code</label>
              <div className="flex gap-2">
                <input
                  value={activeCart.couponCode}
                  onChange={(e) => updateActiveCart({ couponCode: e.target.value, couponDiscount: 0 })}
                  placeholder="Enter code"
                  className="flex-1 min-w-0 border border-border bg-background text-foreground rounded-md p-2 text-xs uppercase"
                />
                <button type="button" onClick={handleApplyCoupon} disabled={couponLoading} className="border border-border rounded-md px-2.5 py-1 text-xs font-medium text-foreground">
                  {couponLoading ? "..." : "Apply"}
                </button>
              </div>
              {activeCart.couponDiscount > 0 && <p className="text-[10px] text-green-600 mt-1">Coupon discount: {formatMoney(activeCart.couponDiscount)}</p>}
            </div>

            <div>
              <label className="text-xs font-medium block mb-1 text-foreground">Payment Method</label>
              <select value={activeCart.paymentMethod} onChange={(e) => updateActiveCart({ paymentMethod: e.target.value })} className={field}>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="credit">Credit</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-medium block mb-1 text-foreground">Amount Paid (₹)</label>
              <input type="number" min="0" value={activeCart.amountPaid} onChange={(e) => updateActiveCart({ amountPaid: Number(e.target.value) })} className={field} />
              <button type="button" onClick={() => updateActiveCart({ amountPaid: totals.total, splitEnabled: false, splitAmount: 0 })} className="text-[10px] text-brand mt-1">
                Pay full amount ({formatMoney(totals.total)})
              </button>
            </div>

            <label className="flex items-center gap-1.5 text-xs text-foreground">
              <input type="checkbox" checked={activeCart.splitEnabled} onChange={(e) => updateActiveCart({ splitEnabled: e.target.checked })} />
              Split across two payment methods
            </label>

            {activeCart.splitEnabled && (
              <div className="grid grid-cols-2 gap-2">
                <select value={activeCart.splitMethod} onChange={(e) => updateActiveCart({ splitMethod: e.target.value })} className={field}>
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="card">Card</option>
                </select>
                <input type="number" min="0" value={activeCart.splitAmount} onChange={(e) => updateActiveCart({ splitAmount: Number(e.target.value) })} placeholder="Amount" className={field} />
              </div>
            )}

            {usesUpi && shop && activeCart.items.length > 0 && (
              <div className="border border-border rounded-md p-3 text-center space-y-1">
                {!shop.upi_id ? (
                  <p className="text-[11px] text-muted-foreground">To show a payment QR here, the owner can save the shop&apos;s UPI ID in Settings.</p>
                ) : upiAmount <= 0 ? (
                  <p className="text-[11px] text-muted-foreground">Enter the amount paid by UPI to show the QR.</p>
                ) : paidNow > totals.total ? (
                  <p className="text-[11px] text-red-600">The amount paid is more than the bill total.</p>
                ) : (
                  <>
                    <div className="flex justify-center"><UpiQr link={upiLink({ upiId: shop.upi_id, shopName: shop.name, amount: upiAmount, note: `Bill from ${shop.name}` })} label={`UPI QR for ${showExact(upiAmount)}`} /></div>
                    <p className="text-base font-bold text-foreground">{showExact(upiAmount)}</p>
                    <p className="text-[11px] text-muted-foreground break-all">{shop.upi_id}</p>
                    {counter.screenId && <p className={`text-[11px] ${counter.silent ? "text-red-600" : "text-green-600"}`}>{counter.silent ? "The counter screen is not answering. Check that phone, or use the QR sticker." : "Also on the counter screen."}</p>}
                    <p className="text-[11px] text-foreground">Check that the money arrived before you press Complete Sale.</p>
                  </>
                )}
              </div>
            )}

            <div className="border-t border-border pt-2.5 space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={activeCart.discountEnabled}
                  onChange={(e) => updateActiveCart({ discountEnabled: e.target.checked, discount: e.target.checked ? activeCart.discount : 0 })}
                />
                Apply Billing Discount
              </label>
              {activeCart.discountEnabled && (
                <div>
                  <input type="number" min="0" value={activeCart.discount} onChange={(e) => updateActiveCart({ discount: Number(e.target.value) })} placeholder="Discount (₹)" className={field} />
                  <p className="text-[10px] text-muted-foreground mt-1">Comes off the whole bill. GST is then worked out on what is left.</p>
                </div>
              )}
              {paidNow > 0 && due > 0 && (
                <button type="button" onClick={makeRemainingDiscount} className="w-full border border-dashed border-brand text-brand rounded-md p-2 text-xs font-medium">
                  Make remaining {formatMoney(due)} a billing discount
                </button>
              )}
            </div>
          </div>

          {!activeCart.customerId && totals.total >= 50000 && (
            <div className="bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 rounded-lg p-2.5 text-xs">
              This sale is ₹50,000 or more to a walk-in customer. GST rules require the buyer's name, address and state on invoices this large. Consider using "+ New customer" above.
            </div>
          )}

          <div className="bg-card border border-border rounded-lg p-3 space-y-1 text-xs">
            <div className="flex justify-between"><span className="text-muted-foreground">Subtotal (incl. GST)</span><span className="text-foreground">{formatMoney(totals.gross)}</span></div>
            {totals.discount > 0 && <div className="flex justify-between"><span className="text-muted-foreground">Discount</span><span className="text-foreground">-{formatMoney(totals.discount)}</span></div>}
            {roundMoney(totals.roundOff) !== 0 && <div className="flex justify-between"><span className="text-muted-foreground">Round off</span><span className="text-foreground">{formatMoney(totals.roundOff)}</span></div>}
            <div className="flex justify-between font-semibold text-base border-t border-border pt-2 mt-2 text-foreground"><span>Total</span><span>{formatMoney(totals.total)}</span></div>
            <div className="flex justify-between text-[11px] text-muted-foreground"><span>Taxable value {formatMoney(totals.taxable)}</span><span>GST included {formatMoney(totals.tax)}</span></div>
            <div className="flex justify-between text-red-600 font-medium"><span>Due</span><span>{formatMoney(Math.max(due, 0))}</span></div>
          </div>

          <button onClick={handleCompleteSale} disabled={loading} className="w-full bg-brand text-brand-foreground rounded-lg p-4 font-semibold text-lg">
            {loading ? "Processing..." : online ? "Complete Sale" : "Complete Sale (no internet)"}
          </button>
        </div>
      </div>
    </div>
    </>
  );
}
