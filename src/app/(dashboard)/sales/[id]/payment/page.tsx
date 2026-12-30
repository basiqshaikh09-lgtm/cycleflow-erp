"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import ConfirmDialog from "@/components/confirm-dialog";

export default function SalePaymentPage() {
  const router = useRouter();
  const params = useParams();
  const supabase = createClient();
  const invoiceId = params.id as string;

  const [invoice, setInvoice] = useState<any>(null);
  const [payments, setPayments] = useState<any[]>([]);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [loading, setLoading] = useState(false);
  const [writeOffLoading, setWriteOffLoading] = useState(false);
  const [fetching, setFetching] = useState(true);

  async function load() {
    const { data: inv } = await supabase
      .from("sales_invoices")
      .select("*, customers(name)")
      .eq("id", invoiceId)
      .single();
    setInvoice(inv);
    if (inv) setAmount(String(inv.amount_due));

    const { data: pay } = await supabase
      .from("sales_payments")
      .select("*")
      .eq("invoice_id", invoiceId)
      .order("created_at", { ascending: false });
    setPayments(pay ?? []);
    setFetching(false);
  }

  useEffect(() => {
    load();
  }, [invoiceId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    const { error } = await supabase.rpc("record_sale_payment", {
      p_invoice_id: invoiceId,
      p_amount: Number(amount),
      p_payment_method: method,
    });

    setLoading(false);

    if (error) {
      toast.error(getFriendlyErrorMessage(error));
      return;
    }

    toast.success("Payment recorded.");
    router.push("/sales");
    router.refresh();
  }

    async function handleWriteOff() {
    setWriteOffLoading(true);

    const writeOffAmount = Number(invoice.amount_due);
    const { error } = await supabase.rpc("write_off_sale_balance", { p_invoice_id: invoiceId });

    if (error) {
      toast.error(getFriendlyErrorMessage(error));
      setWriteOffLoading(false);
      return;
    }

    try {
      const { postSaleWriteOffEntry } = await import("@/services/accounting.service");
      await postSaleWriteOffEntry(supabase, invoice.organization_id, invoiceId, writeOffAmount);
    } catch (err: any) {
      console.error("Accounting entry failed for write-off:", err);
      await supabase.from("accounting_failures").insert({
        organization_id: invoice.organization_id,
        reference_type: "sale_writeoff",
        reference_id: invoiceId,
        error_message: err?.message ?? "Unknown accounting error",
      });
    }

    setWriteOffLoading(false);
    toast.success("Remaining balance written off as discount.");
    router.push("/sales");
    router.refresh();
  }

  if (fetching) return <p className="text-muted-foreground text-xs">Loading...</p>;
  if (!invoice) return <p className="text-muted-foreground text-xs">Invoice not found.</p>;

  return (
    <div className="max-w-md space-y-3">
      <div>
        <Link prefetch={false} href="/sales" className="text-xs text-brand">← Back to Sales</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">Record Payment</h1>
        <p className="text-muted-foreground text-xs">{invoice.invoice_number} — {invoice.customers?.name ?? "Walk-in"}</p>
      </div>

      <div className="bg-card border border-border rounded-lg p-4 text-xs space-y-1">
        <div className="flex justify-between"><span className="text-muted-foreground">Total</span><span className="text-foreground">₹{invoice.total}</span></div>
        <div className="flex justify-between"><span className="text-muted-foreground">Paid so far</span><span className="text-foreground">₹{invoice.amount_paid}</span></div>
        <div className="flex justify-between font-semibold"><span className="text-foreground">Amount Due</span><span className="text-red-600">₹{invoice.amount_due}</span></div>
      </div>

      {Number(invoice.amount_due) <= 0 ? (
        <div className="bg-green-50 dark:bg-green-950/30 text-green-700 dark:text-green-400 rounded-lg p-3 text-xs">
          This invoice is fully paid.
        </div>
      ) : (
        <>
          <form onSubmit={handleSubmit} className="bg-card border border-border rounded-lg p-5 space-y-3">
            <input
              type="number"
              step="0.01"
              min="0.01"
              max={invoice.amount_due}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Payment amount"
              required
              className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs"
            />
            <select value={method} onChange={(e) => setMethod(e.target.value)} className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs">
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="card">Card</option>
              <option value="bank_transfer">Bank Transfer</option>
            </select>
            <button type="submit" disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
              {loading ? "Recording..." : "Record Payment"}
            </button>
          </form>

          {invoice.type !== "opening" && <ConfirmDialog
            trigger={
              <button className="w-full border border-dashed border-border rounded-md p-2 text-xs text-muted-foreground hover:text-foreground">
                Write off remaining ₹{invoice.amount_due} as discount instead
              </button>
            }
            title="Write off the remaining balance?"
                       description={`This marks the ₹${invoice.amount_due} still owed as a discount instead of collecting it, closes the invoice, and correctly adjusts your Sales Revenue and Trial Balance.`}
            confirmLabel="Write Off"
            onConfirm={handleWriteOff}
          />}
        </>
      )}

      {payments.length > 0 && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <h2 className="text-xs font-semibold px-3 py-2 border-b border-border text-foreground">Payment History</h2>
          <div className="divide-y divide-border">
            {payments.map((p) => (
              <div key={p.id} className="px-3 py-2 flex justify-between text-xs">
                <span className="text-muted-foreground capitalize">{Number(p.amount) < 0 ? "Given back, " : ""}{p.payment_method} — {new Date(p.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</span>
                <span className="text-foreground font-medium">₹{p.amount}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}