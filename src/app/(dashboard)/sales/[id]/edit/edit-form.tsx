"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import { computeInclusiveTotals, formatMoney, roundMoney } from "@/lib/money";
import { REASONS, collectNow, editMoney, readLine } from "@/lib/edit-bill";
import { invalidatePOSCache } from "@/lib/pos-cache";

interface Line { itemId: string | null; productId: string; name: string; sku: string; quantity: string; price: string; gst: number; canSell: number }
interface Bill { id: string; customerId: string | null; customerName: string | null; discount: number; total: number; due: number; method: string; paid: number; later: number; version: number; today: boolean }
interface Payment { id: string; amount: number; method: string; at: string }
interface Found { id: string; name: string; sku: string; selling_price: number; gst_rate: number | null; stock: number }
interface Person { id: string; name: string; phone: string | null }

const METHODS = [["cash", "Cash"], ["upi", "UPI"], ["card", "Card"], ["credit", "Credit (pay later)"], ["bank_transfer", "Bank transfer"]];
const clean = (s: string) => s.replace(/[,()%*\\"]/g, " ").trim().slice(0, 60);

// Asks the database while the person types, a moment after the last letter.
function useSearch<T>(term: string, ask: (t: string) => PromiseLike<{ data: T[] | null }>): T[] {
  const [rows, setRows] = useState<T[]>([]);
  useEffect(() => {
    const t = clean(term);
    if (t.length < 2) { setRows([]); return; }
    let live = true;
    const wait = setTimeout(() => { ask(t).then(({ data }) => { if (live) setRows(data ?? []); }); }, 250);
    return () => { live = false; clearTimeout(wait); };
  }, [term]);
  return rows;
}

export default function EditForm({ orgId, bill, lines: first, payments }: { orgId: string; bill: Bill; lines: Line[]; payments: Payment[] }) {
  const supabase = useRef(createClient()).current;
  const [lines, setLines] = useState<Line[]>(first);
  const [discount, setDiscount] = useState(String(bill.discount));
  const [customer, setCustomer] = useState<{ id: string | null; name: string | null }>({ id: bill.customerId, name: bill.customerName });
  const [changing, setChanging] = useState(false);
  const [method, setMethod] = useState(bill.method);
  const [paid, setPaid] = useState(String(bill.paid));
  const [details, setDetails] = useState(false);
  const [back, setBack] = useState("cash"); // how the extra money was given back; "" = it was not
  const [more, setMore] = useState<string | null>(null); // how the rest was paid; "" = it goes to the customer's dues
  const [reason, setReason] = useState("");
  const [find, setFind] = useState("");
  const [who, setWho] = useState("");
  const [saving, setSaving] = useState(false);

  const found = useSearch<Found>(find, (t) => supabase.from("products").select("id, name, sku, selling_price, gst_rate, stock").eq("organization_id", orgId).or(`name.ilike.%${t}%,sku.ilike.%${t}%,barcode.eq.${t}`).order("name").limit(8));
  const people = useSearch<Person>(who, (t) => supabase.from("customers").select("id, name, phone").eq("organization_id", orgId).or(`name.ilike.%${t}%,phone.ilike.%${t}%`).order("name").limit(8));

  const read = lines.map(readLine);
  const linesOk = lines.length > 0 && read.every((r) => r !== null);
  const off = /^\d{0,8}$/.test(discount.trim()) ? Number(discount.trim() || 0) : null;
  const paidNumber = /^\d{0,8}(\.\d{0,2})?$/.test(paid.trim()) ? Number(paid.trim() || 0) : null;
  const totals = computeInclusiveTotals(lines.map((l, i) => ({ amount: read[i] ? read[i]!.quantity * read[i]!.price : 0, gstRate: l.gst })), off ?? 0);
  const money = editMoney(totals.total, paidNumber ?? 0, bill.later);
  // The usual case needs no questions: a lower total = money given back, a higher total = the customer paid the rest.
  const rest = paidNumber === bill.paid ? Math.max(money.due - bill.due, 0) : 0;
  const usual = ["cash", "upi", "card"].includes(method) ? method : "cash";
  const moreBy = !customer.id ? (more || usual) : (more ?? "");
  const collect = rest > 0 && moreBy !== "";
  const owes = money.due - (collect ? rest : 0);

  const problem = lines.length === 0 ? "A bill needs at least one item. To cancel the whole sale, use Return."
    : !linesOk ? "Check the quantity and price of each item."
    : off === null ? "The discount must be in whole rupees."
    : totals.discountTooHigh ? "The discount is more than the bill."
    : paidNumber === null ? "Check the amount paid."
    : !customer.id && owes > bill.due ? "The amount paid is less than the total. Correct the amount paid, or choose the customer who owes the rest."
    : reason.trim().length < 3 ? "Write a short reason."
    : null;

  const set = (i: number, change: Partial<Line>) => setLines((p) => p.map((l, n) => (n === i ? { ...l, ...change } : l)));

  function add(p: Found) {
    setFind("");
    const at = lines.findIndex((l) => l.productId === p.id);
    if (at >= 0) { set(at, { quantity: String((Number(lines[at].quantity) || 0) + 1) }); return; }
    const before = first.find((l) => l.productId === p.id); // taken off by mistake: comes back with its old GST rate
    setLines((l) => [...l, before ? { ...before, quantity: "1" } : { itemId: null, productId: p.id, name: p.name, sku: p.sku, quantity: "1", price: String(Number(p.selling_price)), gst: Number(p.gst_rate ?? 18), canSell: Number(p.stock) }]);
  }

  async function overLimit(): Promise<boolean> {
    if (!customer.id || owes <= 0) return false;
    const { data } = await supabase.from("customers").select("credit_limit, pending_amount").eq("id", customer.id).single();
    const limit = Number(data?.credit_limit ?? 0);
    const others = Number(data?.pending_amount ?? 0) - (customer.id === bill.customerId ? bill.due : 0);
    if (limit <= 0 || others + owes <= limit || (customer.id === bill.customerId && owes <= bill.due)) return false;
    toast.error(`This would exceed the customer's credit limit (${formatMoney(limit)}). They would owe ${formatMoney(others + owes)}.`);
    return true;
  }

  // Weak internet: the correction can be saved while the answer gets lost. Then it is done, not an error.
  async function alreadySaved(): Promise<boolean> {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const { data } = await supabase.from("bill_versions").select("created_by, reason").eq("invoice_id", bill.id).eq("version", bill.version + 1).maybeSingle();
      return !!data && data.created_by === session?.user.id && data.reason === reason.trim();
    } catch { return false; }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (problem) { toast.error(problem); return; }
    setSaving(true);
    const notBack = money.extra > 0 && back === "" && money.paidIfNothingBack !== null;
    // The rest, paid now: on a bill of today it is simply part of the payment. On an older bill it is a payment of today.
    const step = collectNow(collect ? rest : 0, bill.today && moreBy === method);
    try {
      if (await overLimit()) { setSaving(false); return; }
      const { error } = await supabase.rpc("edit_sale", {
        p_invoice_id: bill.id,
        p_items: lines.map((l, i) => ({ item_id: l.itemId, product_id: l.productId, quantity: read[i]!.quantity, unit_price: read[i]!.price })),
        p_customer_id: customer.id,
        p_discount: off,
        p_payment_method: method,
        p_paid: notBack ? money.paidIfNothingBack : roundMoney(((paidNumber ?? 0) + step.withBill) * 100) / 100,
        p_reason: reason.trim(),
        p_version: bill.version,
        p_money_back: money.extra > 0 && !notBack ? back || "cash" : null,
      });
      if (error && !(await alreadySaved())) throw error;
    } catch (err) {
      if (!(await alreadySaved())) { toast.error(getFriendlyErrorMessage(err)); setSaving(false); return; }
    }
    invalidatePOSCache();
    if (step.separate > 0) {
      const { error } = await supabase.rpc("record_sale_payment", { p_invoice_id: bill.id, p_amount: step.separate, p_payment_method: moreBy });
      if (error) {
        toast.error(`The bill is corrected, but the ${formatMoney(step.separate)} is not recorded yet. Record it on the next page.`);
        setTimeout(() => window.location.assign(`/sales/${bill.id}/payment`), 2500);
        return;
      }
    }
    toast.success("Bill corrected.");
    window.location.assign(`/receipt/${bill.id}`);
  }

  const input = "border border-border bg-background text-foreground rounded-md p-2 text-sm";
  const card = "bg-card border border-border rounded-lg p-4 space-y-3";
  const box = "rounded-md border border-amber-600/50 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-2 text-xs text-foreground";
  const pick = (on: boolean) => `rounded-full border px-3 py-1.5 text-xs ${on ? "border-brand bg-brand text-brand-foreground" : "border-border bg-card text-foreground"}`;
  return (
    <form onSubmit={save} className="space-y-3">
      <section className={card}>
        <div>
          <h2 className="text-sm font-semibold text-foreground">Items</h2>
          <p className="text-[11px] text-muted-foreground">Item has a small defect? Just lower its price.</p>
        </div>
        <ul className="divide-y divide-border">
          {lines.map((l, i) => {
            const r = read[i];
            return (
              <li key={`${l.itemId ?? "new"}-${l.productId}-${i}`} className="py-2 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm text-foreground min-w-0 break-words">{l.name} <span className="text-[11px] text-muted-foreground">{l.sku}{!l.itemId ? " · new" : ""}</span></p>
                  <button type="button" onClick={() => setLines((p) => p.filter((_, n) => n !== i))} aria-label={`Remove ${l.name}`} className="p-1 text-red-600"><Trash2 size={16} /></button>
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <label className="flex items-center gap-1.5">Qty<input value={l.quantity} onChange={(e) => set(i, { quantity: e.target.value })} inputMode="numeric" aria-label={`Quantity of ${l.name}`} className={`${input} w-16 text-right`} /></label>
                  <label className="flex items-center gap-1.5">× ₹<input value={l.price} onChange={(e) => set(i, { price: e.target.value })} inputMode="decimal" aria-label={`Price of ${l.name}`} className={`${input} w-24 text-right`} /></label>
                  <span className="flex-1 text-right text-sm text-foreground">{r ? formatMoney(r.quantity * r.price) : "Check"}</span>
                </div>
                {r && r.quantity > l.canSell && <p className="text-[11px] text-red-600">Only {l.canSell} can be on this bill (stock).</p>}
              </li>
            );
          })}
        </ul>
        <div>
          <input value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (found.length === 1) add(found[0]); } }} placeholder="Add an item: name, SKU or barcode" aria-label="Add an item" autoComplete="off" className={`${input} w-full`} />
          {found.length > 0 && (
            <ul className="mt-1 border border-border rounded-md divide-y divide-border">
              {found.map((p) => (
                <li key={p.id}><button type="button" onClick={() => add(p)} className="w-full flex justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-muted"><span className="text-foreground">{p.name} <span className="text-muted-foreground">({p.sku})</span></span><span className="whitespace-nowrap text-muted-foreground">{formatMoney(p.selling_price)} · stock {p.stock}</span></button></li>
              ))}
            </ul>
          )}
        </div>
        <label className="flex items-center justify-between gap-2 text-xs text-muted-foreground">Discount on the bill (₹)<input value={discount} onChange={(e) => setDiscount(e.target.value)} inputMode="numeric" className={`${input} w-24 text-right`} /></label>
      </section>

      <section className={card}>
        <h2 className="text-sm font-semibold text-foreground">Customer</h2>
        <div className="flex items-center justify-between gap-2 text-sm">
          <p className="text-foreground min-w-0 break-words">{customer.name ?? "Walk-in customer"}</p>
          <button type="button" onClick={() => { setChanging(!changing); setWho(""); }} className="text-xs text-brand">{changing ? "Close" : "Change"}</button>
        </div>
        {changing && (
          <div className="space-y-1">
            <input value={who} onChange={(e) => setWho(e.target.value)} placeholder="Search name or phone" aria-label="Search customer" autoComplete="off" className={`${input} w-full`} />
            <ul className="border border-border rounded-md divide-y divide-border">
              {people.map((p) => <li key={p.id}><button type="button" onClick={() => { setCustomer({ id: p.id, name: p.name }); setChanging(false); }} className="w-full px-3 py-2 text-left text-xs text-foreground hover:bg-muted">{p.name} <span className="text-muted-foreground">{p.phone}</span></button></li>)}
              <li><button type="button" onClick={() => { setCustomer({ id: null, name: null }); setChanging(false); }} className="w-full px-3 py-2 text-left text-xs text-foreground hover:bg-muted">Walk-in customer</button></li>
            </ul>
            <p className="text-[11px] text-muted-foreground">A new customer? Add them in Customers first.</p>
          </div>
        )}
      </section>

      <section className={card}>
        <div className="space-y-1 text-sm">
          <div className="flex justify-between text-muted-foreground text-xs"><span>Total before</span><span>{formatMoney(bill.total)}</span></div>
          <div className="flex justify-between font-bold text-foreground"><span>New total</span><span>{linesOk ? formatMoney(totals.total) : "-"}</span></div>
          <div className="flex justify-between text-muted-foreground text-xs"><span>GST inside</span><span>{linesOk ? formatMoney(totals.tax) : "-"}</span></div>
          {linesOk && owes > 0 && <div className="flex justify-between font-medium text-red-600"><span>Still to pay</span><span>{formatMoney(owes)}</span></div>}
        </div>

        {linesOk && money.extra > 0 && (
          <fieldset className={box}>
            <legend className="sr-only">Money given back</legend>
            <p className="text-sm font-semibold">Give back {formatMoney(money.extra)} to the customer</p>
            <div className="flex flex-wrap gap-1.5">
              {[["cash", "Cash"], ["upi", "UPI"], ["bank_transfer", "Bank transfer"]].map(([v, l]) => <button key={v} type="button" aria-pressed={back === v} onClick={() => setBack(v)} className={pick(back === v)}>{l}</button>)}
              {money.paidIfNothingBack !== null && <button type="button" aria-pressed={back === ""} onClick={() => setBack("")} className={pick(back === "")}>Not given back</button>}
            </div>
            {back === "" && money.paidIfNothingBack !== null && <p>Then the bill will say the customer paid only {formatMoney(totals.total)}.</p>}
          </fieldset>
        )}

        {linesOk && rest > 0 && (
          <fieldset className={box}>
            <legend className="sr-only">Rest of the money</legend>
            <p className="text-sm font-semibold">Customer pays {formatMoney(rest)} more</p>
            <div className="flex flex-wrap gap-1.5">
              {[["cash", "Cash"], ["upi", "UPI"], ["card", "Card"]].map(([v, l]) => <button key={v} type="button" aria-pressed={moreBy === v} onClick={() => setMore(v)} className={pick(moreBy === v)}>{l}</button>)}
              {customer.id && <button type="button" aria-pressed={moreBy === ""} onClick={() => setMore("")} className={pick(moreBy === "")}>Pays later</button>}
            </div>
          </fieldset>
        )}

        <button type="button" onClick={() => setDetails(!details)} aria-expanded={details} className="text-xs text-brand">{details ? "Hide payment details" : "Payment type or amount paid was wrong?"}</button>
        {details && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-muted-foreground space-y-1"><span className="block">Payment type</span>
                <select value={method} onChange={(e) => setMethod(e.target.value)} className={`${input} w-full`}>
                  {METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  {!METHODS.some(([v]) => v === method) && <option value={method}>{method.replace(/_/g, " ")}</option>}
                </select>
              </label>
              <label className="text-xs text-muted-foreground space-y-1"><span className="block">Paid when the bill was made (₹)</span>
                <input value={paid} onChange={(e) => setPaid(e.target.value)} inputMode="decimal" className={`${input} w-full text-right`} />
              </label>
            </div>
            {payments.length > 0 && (
              <ul className="text-xs text-muted-foreground space-y-0.5">
                {payments.map((p) => <li key={p.id} className="flex justify-between"><span>{p.amount < 0 ? "Given back" : "Paid later"} ({p.method.replace(/_/g, " ")}), {new Date(p.at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" })}</span><span>{formatMoney(p.amount)}</span></li>)}
              </ul>
            )}
          </>
        )}
      </section>

      <section className={card}>
        <label className="block text-sm font-semibold text-foreground space-y-2"><span>Reason</span>
          <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Why is this bill corrected?" className={`${input} w-full font-normal`} />
        </label>
        <div className="flex flex-wrap gap-1.5">
          {REASONS.map((r) => <button key={r} type="button" onClick={() => setReason(r)} className="border border-border rounded-full px-2.5 py-1 text-[11px] text-foreground">{r}</button>)}
        </div>
        <button type="submit" disabled={saving} className="w-full bg-brand text-brand-foreground rounded-md p-2.5 text-sm font-medium disabled:opacity-50">{saving ? "Saving..." : linesOk && money.extra > 0 && back ? `Save and give back ${formatMoney(money.extra)}` : linesOk && collect ? `Save and take ${formatMoney(rest)}` : "Save corrected bill"}</button>
        <p className="text-[11px] text-muted-foreground">Stock, dues, accounts and GST are corrected together. The old bill is kept below. If the customer has a printed copy, give them the new one.</p>
      </section>
    </form>
  );
}
