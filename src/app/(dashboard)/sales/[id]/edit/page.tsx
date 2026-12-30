import { notFound } from "next/navigation";
import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canEditBills, paidAtCounter, whyNotEditable } from "@/lib/edit-bill";
import { isFinancialRole } from "@/lib/report-access";
import { todayIST } from "@/lib/dates";
import { monthName } from "@/lib/month-lock";
import EditForm from "./edit-form";
import EarlierVersions, { type BillVersion } from "./earlier-versions";

export default async function EditBillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, org, role } = await getCurrentOrg();
  const mayEdit = canEditBills(role);
  if (!mayEdit && !isFinancialRole(role)) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">Only the owner, an admin or a manager can correct a bill.</p></div>;
  }

  const [{ data: bill }, { data: items }, { data: payments }, { data: returns }, { data: lock }, { data: versions, error: versionsError }] = await Promise.all([
    supabase.from("sales_invoices").select("*, customers(name, phone)").eq("id", id).eq("organization_id", org.id).single(),
    supabase.from("sales_invoice_items").select("id, product_id, quantity, unit_price, tax_rate, price_mode, product_name, product_sku, products(name, sku, stock)").eq("invoice_id", id).order("product_name").order("id"),
    supabase.from("sales_payments").select("id, amount, payment_method, created_at").eq("invoice_id", id).order("created_at"),
    supabase.from("credit_notes").select("id").eq("sales_invoice_id", id).limit(1),
    supabase.from("period_locks").select("locked_through").eq("organization_id", org.id).maybeSingle(),
    supabase.from("bill_versions").select("id, version, saved, reason, money_back, created_at, created_name").eq("invoice_id", id).order("version", { ascending: false }),
  ]);
  if (!bill || !["invoice", "opening"].includes(bill.type)) notFound();

  const day = new Date(bill.created_at).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const why = whyNotEditable({
    type: bill.type, hasReturn: (returns ?? []).length > 0, writtenOff: Number(bill.written_off ?? 0), oldStyle: (items ?? []).some((i) => i.price_mode !== "inclusive"), day, lockedThrough: lock?.locked_through ?? null,
  });
  const { paid, later } = paidAtCounter(Number(bill.amount_paid), payments ?? []);
  const lastMonth = day.slice(0, 7) < todayIST().slice(0, 7);

  return (
    <div className="max-w-2xl space-y-3 pb-16">
      <div>
        <a href={`/receipt/${bill.id}`} className="text-xs text-brand">← Back to the bill</a>
        <h1 className="text-xl font-bold text-foreground mt-1">{mayEdit ? "Edit Bill" : "Bill History"} {bill.invoice_number}</h1>
        <p className="text-muted-foreground text-xs">
          {new Date(bill.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" })}. The bill number and date stay the same.
        </p>
      </div>

      {!mayEdit ? null : versionsError ? (
        <div className="bg-card border border-border rounded-lg p-6"><p className="text-red-600 text-xs">Editing bills is not ready yet: the database file 2026-12-31-edit-bill.sql has not been run.</p></div>
      ) : why ? (
        <div className="bg-card border border-border rounded-lg p-4 space-y-2">
          <p className="text-sm text-foreground">{why}</p>
          {bill.type === "invoice" && <Link prefetch={false} href={`/sales/${bill.id}/return`} className="text-xs text-brand">Go to Return</Link>}
        </div>
      ) : (
        <>
          {lastMonth && (
            <div className="rounded-lg border border-amber-600/50 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-foreground">
              This bill is from <b>{monthName(day)}</b>. If the GST return for {monthName(day)} is already filed, don&apos;t edit it: use <Link prefetch={false} href={`/sales/${bill.id}/return`} className="text-brand">Return</Link> and make a new bill.
            </div>
          )}
          <EditForm
            orgId={org.id}
            bill={{
              id: bill.id, customerId: bill.customer_id, customerName: bill.bill_to?.name ?? (bill.customers as any)?.name ?? null, discount: Number(bill.discount), total: Number(bill.total), due: Number(bill.amount_due),
              method: bill.payment_method ?? "cash", paid, later, version: (versions ?? []).length, today: day === todayIST(),
            }}
            lines={(items ?? []).map((i) => {
              const p = i.products as any;
              return { itemId: i.id, productId: i.product_id, name: i.product_name ?? p?.name ?? "Item", sku: i.product_sku ?? p?.sku ?? "", quantity: String(i.quantity), price: String(Number(i.unit_price)), gst: Number(i.tax_rate ?? 18), canSell: Number(p?.stock ?? 0) + Number(i.quantity) };
            })}
            payments={(payments ?? []).map((p) => ({ id: p.id, amount: Number(p.amount), method: p.payment_method, at: p.created_at }))}
          />
        </>
      )}

      <EarlierVersions versions={(versions ?? []) as BillVersion[]} />
    </div>
  );
}
