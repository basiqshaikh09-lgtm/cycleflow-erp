"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { confirmPurchaseBill } from "@/services/purchase-order.service";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import { computeBillTotals, formatMoney, GST_RATES, roundMoney } from "@/lib/money";
import { todayIST } from "@/lib/dates";

interface CatalogProduct { id: string; name: string; sku: string; purchase_price: number; gst_rate: number; }
interface OrderItem { product_id: string; name: string; sku: string; ordered: number; received: number; unit_cost: number; gst_rate: number; }

interface Line {
  key: string;
  product_id: string | null;
  name: string;
  sku: string;
  isNew: boolean;
  ordered: number;
  alreadyReceived: number;
  quantity: number;
  unit_cost: number;
  gst_rate: number;
  selling_price: number;
  category: string;
}

const TONES: Record<string, string> = {
  green: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300",
  amber: "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300",
  red: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",
};

function lineStatus(l: Line): { label: string; tone: string } {
  if (l.isNew) return { label: "NEW PRODUCT", tone: "amber" };
  if (l.ordered === 0) return { label: "NOT ON ORDER", tone: "amber" };
  const pending = Math.max(l.ordered - l.alreadyReceived, 0);
  if (l.quantity === 0) {
    return pending === 0 ? { label: "ALREADY RECEIVED", tone: "green" } : { label: "NOT BILLED", tone: "red" };
  }
  const diff = l.quantity - pending;
  if (diff === 0) return { label: "MATCHED", tone: "green" };
  if (diff < 0) return { label: `SHORT BY ${-diff}`, tone: "red" };
  return { label: `EXTRA ${diff}`, tone: "amber" };
}

function isOk(status: { label: string }) {
  return status.label === "MATCHED" || status.label === "ALREADY RECEIVED";
}

function lineIssues(l: Line): string[] {
  if (l.quantity <= 0) return [];
  const issues: string[] = [];
  const label = l.name.trim() || "New product";
  if (l.isNew) {
    if (!l.name.trim()) issues.push("New product: name is missing");
    if (!l.sku.trim()) issues.push(`${label}: SKU is missing`);
    if (l.selling_price <= 0) issues.push(`${label}: selling price is missing`);
  }
  if (l.unit_cost <= 0) issues.push(`${label}: purchase price is missing`);
  return issues;
}

export default function BillForm({
  organizationId,
  purchaseOrderId,
  poNumber,
  supplierName,
  orderItems,
  catalog,
}: {
  organizationId: string;
  purchaseOrderId: string;
  poNumber: string;
  supplierName: string;
  orderItems: OrderItem[];
  catalog: CatalogProduct[];
}) {
  const router = useRouter();
  const supabase = createClient();
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const [lines, setLines] = useState<Line[]>(() =>
    orderItems.map((i) => ({
      key: i.product_id,
      product_id: i.product_id,
      name: i.name,
      sku: i.sku,
      isNew: false,
      ordered: i.ordered,
      alreadyReceived: i.received,
      quantity: Math.max(i.ordered - i.received, 0),
      unit_cost: i.unit_cost,
      gst_rate: i.gst_rate,
      selling_price: 0,
      category: "",
    }))
  );
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState("");
  const [billDate, setBillDate] = useState(() => todayIST());
  const [discount, setDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [amountPaid, setAmountPaid] = useState(0);
  const [reviewed, setReviewed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [np, setNp] = useState({ name: "", sku: "", category: "accessory", selling_price: 0, gst_rate: null as number | null, unit_cost: 0, quantity: 1 });

  function updateLine(key: string, changes: Partial<Line>) {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...changes } : l)));
  }

  function addCatalogProduct(productId: string) {
    const p = catalog.find((c) => c.id === productId);
    if (!p || lines.some((l) => l.product_id === p.id)) return;
    setLines((prev) => [...prev, {
      key: p.id, product_id: p.id, name: p.name, sku: p.sku, isNew: false,
      ordered: 0, alreadyReceived: 0, quantity: 1, unit_cost: p.purchase_price, gst_rate: p.gst_rate,
      selling_price: 0, category: "",
    }]);
  }

  function addNewProduct() {
    if (!np.name.trim() || !np.sku.trim()) { toast.error("Enter the new product's name and SKU."); return; }
    const gstRate = np.gst_rate;
    if (gstRate === null) { toast.error("Choose the GST rate of the new product."); return; }
    const sku = np.sku.trim().toLowerCase();
    if (lines.some((l) => l.sku.trim().toLowerCase() === sku) || catalog.some((c) => c.sku.toLowerCase() === sku)) {
      toast.error("That SKU already exists. Pick the existing product instead.");
      return;
    }
    setLines((prev) => [...prev, {
      key: `new-${crypto.randomUUID()}`, product_id: null, name: np.name.trim(), sku: np.sku.trim(), isNew: true,
      ordered: 0, alreadyReceived: 0, quantity: Math.max(1, np.quantity), unit_cost: np.unit_cost, gst_rate: gstRate,
      selling_price: np.selling_price, category: np.category.trim().toLowerCase() || "accessory",
    }]);
    setNp({ name: "", sku: "", category: "accessory", selling_price: 0, gst_rate: null, unit_cost: 0, quantity: 1 });
    setShowNew(false);
  }

  const included = lines.filter((l) => l.quantity > 0);
  const totals = computeBillTotals(included.map((l) => ({ amount: l.quantity * l.unit_cost, gstRate: l.gst_rate })), discount);
  const paid = roundMoney(amountPaid);
  const due = totals.total - paid;

  const issues: string[] = [];
  lines.forEach((l) => issues.push(...lineIssues(l)));
  if (!supplierInvoiceNumber.trim()) issues.push("Enter the supplier's bill number");
  if (included.length === 0) issues.push("Enter a billed quantity for at least one product");
  if (totals.discountTooHigh) issues.push("Discount is more than the bill amount");
  if (paid > totals.total) issues.push("Amount paid is more than the bill total");
  if (paid < 0) issues.push("Amount paid can't be negative");

  const hasDifferences = lines.some((l) => !isOk(lineStatus(l)));
  const needsReview = lines.filter((l) => lineIssues(l).length > 0 || !isOk(lineStatus(l)));
  const ready = lines.filter((l) => !needsReview.includes(l));
  const canConfirm = !loading && issues.length === 0 && (!hasDifferences || reviewed);

  async function handleConfirm() {
    if (!canConfirm) return;
    setLoading(true);
    try {
      const result = await confirmPurchaseBill(supabase, {
        organizationId,
        purchaseOrderId,
        supplierInvoiceNumber: supplierInvoiceNumber.trim(),
        billDate,
        items: included.map((l) =>
          l.isNew
            ? {
                new_product: { name: l.name, sku: l.sku, category: l.category || "accessory", selling_price: l.selling_price, gst_rate: l.gst_rate },
                quantity: l.quantity, unit_cost: l.unit_cost, gst_rate: l.gst_rate,
              }
            : { product_id: l.product_id as string, quantity: l.quantity, unit_cost: l.unit_cost, gst_rate: l.gst_rate }
        ),
        discount: totals.discount,
        paymentMethod,
        amountPaid: paid,
        idempotencyKey,
      });
      toast.success(result.created ? "Bill confirmed. Stock and supplier dues updated." : "This bill was already confirmed.");
      router.push(`/purchases/${result.invoiceId}`);
      router.refresh();
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err));
      setLoading(false);
    }
  }

  const input = "w-full min-w-0 border border-border bg-background text-foreground rounded-md p-2 text-xs";

  // A plain function (not a component), so typing never remounts the inputs.
  function renderLine(l: Line) {
    const status = lineStatus(l);
    const problems = lineIssues(l);
    return (
      <div key={l.key} className="border border-border rounded-md p-2.5 space-y-2 bg-card">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-foreground truncate">{l.name} <span className="text-muted-foreground">({l.sku})</span></p>
            <p className="text-[10px] text-muted-foreground">
              {l.ordered > 0 ? `Ordered ${l.ordered} • Already received ${l.alreadyReceived} • Pending ${Math.max(l.ordered - l.alreadyReceived, 0)}` : "Not on the order"}
            </p>
          </div>
          <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium whitespace-nowrap ${TONES[status.tone]}`}>{status.label}</span>
        </div>

        {l.isNew && (
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[10px] text-muted-foreground">Selling price
              <input type="number" min="0" value={l.selling_price} onChange={(e) => updateLine(l.key, { selling_price: Number(e.target.value) })} className={input} />
            </label>
            <label className="text-[10px] text-muted-foreground">Category
              <input value={l.category} onChange={(e) => updateLine(l.key, { category: e.target.value })} className={input} />
            </label>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          <label className="text-[10px] text-muted-foreground">Qty on bill
            <input type="number" min="0" value={l.quantity} onChange={(e) => updateLine(l.key, { quantity: Math.max(0, Math.round(Number(e.target.value))) })} className={input} />
          </label>
          <label className="text-[10px] text-muted-foreground">Cost
            <input type="number" min="0" value={l.unit_cost} onChange={(e) => updateLine(l.key, { unit_cost: Number(e.target.value) })} className={input} />
          </label>
          <label className="text-[10px] text-muted-foreground">GST
            <select value={l.gst_rate} onChange={(e) => updateLine(l.key, { gst_rate: Number(e.target.value) })} className={input}>
              {GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
            </select>
          </label>
        </div>

        {problems.length > 0 && <p className="text-[10px] text-red-600">{problems.join(" • ")}</p>}
        {l.ordered === 0 && (
          <button type="button" onClick={() => setLines((prev) => prev.filter((x) => x.key !== l.key))} className="text-[10px] text-red-600">Remove line</button>
        )}
      </div>
    );
  }

  const available = catalog.filter((c) => !lines.some((l) => l.product_id === c.id));

  return (
    <div className="max-w-2xl space-y-3">
      <div>
        <Link prefetch={false} href={`/purchases/orders/${purchaseOrderId}`} className="text-xs text-brand">← Back to order</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">Add Purchase Bill</h1>
        <p className="text-muted-foreground text-xs">{poNumber} • {supplierName}. Enter what the supplier's bill shows. Nothing is saved until you confirm.</p>
      </div>

      <div className="bg-card border border-border rounded-lg p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
        <label className="text-[10px] text-muted-foreground">Supplier's bill number *
          <input value={supplierInvoiceNumber} onChange={(e) => setSupplierInvoiceNumber(e.target.value)} className={input} />
        </label>
        <label className="text-[10px] text-muted-foreground">Bill date
          <input type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} className={input} />
        </label>
      </div>

      {needsReview.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-xs font-semibold text-amber-600">Needs review ({needsReview.length})</h2>
          {needsReview.map((l) => renderLine(l))}
        </div>
      )}

      {ready.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-xs font-semibold text-green-600">Ready to import ({ready.length})</h2>
          {ready.map((l) => renderLine(l))}
        </div>
      )}

      <div className="bg-card border border-border rounded-lg p-3 space-y-2">
        <h2 className="text-xs font-semibold text-foreground">Anything else on the bill?</h2>
        <select value="" onChange={(e) => addCatalogProduct(e.target.value)} className={input}>
          <option value="">Add an existing product...</option>
          {available.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
        </select>
        {!showNew ? (
          <button type="button" onClick={() => setShowNew(true)} className="text-xs font-medium text-brand">+ Add a new product (not in your catalog)</button>
        ) : (
          <div className="border border-dashed border-border rounded-md p-2.5 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Product name" value={np.name} onChange={(e) => setNp({ ...np, name: e.target.value })} className={input} />
              <input placeholder="SKU" value={np.sku} onChange={(e) => setNp({ ...np, sku: e.target.value })} className={input} />
              <input placeholder="Category" value={np.category} onChange={(e) => setNp({ ...np, category: e.target.value })} className={input} />
              <select value={np.gst_rate ?? ""} aria-label="GST rate" onChange={(e) => setNp({ ...np, gst_rate: Number(e.target.value) })} className={input}>
                <option value="" disabled>Choose GST</option>
                {GST_RATES.map((r) => <option key={r} value={r}>GST {r}%</option>)}
              </select>
              <label className="text-[10px] text-muted-foreground">Qty
                <input type="number" min="1" value={np.quantity} onChange={(e) => setNp({ ...np, quantity: Number(e.target.value) })} className={input} />
              </label>
              <label className="text-[10px] text-muted-foreground">Purchase price
                <input type="number" min="0" value={np.unit_cost} onChange={(e) => setNp({ ...np, unit_cost: Number(e.target.value) })} className={input} />
              </label>
              <label className="text-[10px] text-muted-foreground col-span-2">Selling price
                <input type="number" min="0" value={np.selling_price} onChange={(e) => setNp({ ...np, selling_price: Number(e.target.value) })} className={input} />
              </label>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={addNewProduct} className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium">Add to bill</button>
              <button type="button" onClick={() => setShowNew(false)} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Cancel</button>
            </div>
          </div>
        )}
      </div>

      <div className="bg-card border border-border rounded-lg p-3 space-y-2">
        <h2 className="text-xs font-semibold text-foreground">Payment</h2>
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
          <label className="text-[10px] text-muted-foreground">Amount paid now (₹)
            <input type="number" min="0" value={amountPaid} onChange={(e) => setAmountPaid(Number(e.target.value))} className={input} />
          </label>
        </div>
        <button type="button" onClick={() => setAmountPaid(totals.total)} className="text-[10px] text-brand">Pay full amount ({formatMoney(totals.total)})</button>

        <div className="border-t border-border pt-2 space-y-1 text-xs">
          <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span className="text-foreground">{formatMoney(totals.subtotal)}</span></div>
          {totals.discount > 0 && <div className="flex justify-between"><span className="text-muted-foreground">Discount</span><span className="text-foreground">-{formatMoney(totals.discount)}</span></div>}
          <div className="flex justify-between"><span className="text-muted-foreground">GST</span><span className="text-foreground">+{formatMoney(totals.tax)}</span></div>
          {roundMoney(totals.roundOff) !== 0 && <div className="flex justify-between"><span className="text-muted-foreground">Round off</span><span className="text-foreground">{formatMoney(totals.roundOff)}</span></div>}
          <div className="flex justify-between font-semibold text-sm border-t border-border pt-1"><span className="text-foreground">Bill total</span><span className="text-foreground">{formatMoney(totals.total)}</span></div>
          <div className="flex justify-between font-medium text-red-600"><span>Supplier due after this bill</span><span>{formatMoney(Math.max(due, 0))}</span></div>
        </div>
      </div>

      {issues.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 rounded-lg p-3 text-xs space-y-0.5">
          <p className="font-semibold">Fix these before confirming:</p>
          {Array.from(new Set(issues)).map((i) => <p key={i}>• {i}</p>)}
        </div>
      )}

      {hasDifferences && (
        <label className="flex items-start gap-2 text-xs text-foreground">
          <input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} className="mt-0.5" />
          <span>I have reviewed the differences between the order and this bill (short, extra, not billed, or new products).</span>
        </label>
      )}

      <button type="button" onClick={handleConfirm} disabled={!canConfirm} className="w-full bg-brand text-brand-foreground rounded-md p-3 text-sm font-medium disabled:opacity-50">
        {loading ? "Confirming..." : "Confirm Purchase Bill"}
      </button>
      <p className="text-[10px] text-muted-foreground">After confirming, you can attach a photo or PDF of the supplier's bill on the purchase page.</p>
    </div>
  );
}