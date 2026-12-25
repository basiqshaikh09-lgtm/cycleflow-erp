import { notFound } from "next/navigation";
import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import { formatMoney } from "@/lib/money";
import ConvertButton from "./convert-button";
import PrintQuotationButton from "./print-button";

export default async function QuotationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Sales")) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">You don&apos;t have access to Sales.</p>
      </div>
    );
  }

  // all at the same time, instead of one after the other
  const [{ data: quote }, { data: items }] = await Promise.all([
    supabase
      .from("sales_invoices")
      .select("*, customers(name, phone, gst)")
      .eq("id", id)
      .eq("organization_id", org.id)
      .eq("type", "quotation")
      .single(),
    supabase
      .from("sales_invoice_items")
      .select("id, quantity, unit_price, total, tax_rate, products(name, sku)")
      .eq("invoice_id", id),
  ]);

  if (!quote) notFound();

  const { data: converted } = quote.converted_to_invoice_id
    ? await supabase.from("sales_invoices").select("id, invoice_number").eq("id", quote.converted_to_invoice_id).maybeSingle()
    : { data: null };

  const showDate = (d: string) => new Date(d).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" });
  const today = new Date().toISOString().slice(0, 10);
  const expired = !quote.converted_to_invoice_id && quote.valid_until && String(quote.valid_until).slice(0, 10) < today;
  const lines = (items ?? []) as any[];
  const gross = lines.reduce((s, l) => s + Number(l.total ?? Number(l.quantity) * Number(l.unit_price)), 0);

  return (
    <div className="max-w-2xl space-y-3 print:max-w-none">
      <div className="flex items-start justify-between gap-2 print:hidden">
        <div>
          <Link prefetch={false} href="/sales/quotations" className="text-xs text-brand">← Back to Quotations</Link>
          <h1 className="text-xl font-bold text-foreground mt-1">{quote.invoice_number}</h1>
          <p className="text-muted-foreground text-xs">
            {quote.customers?.name ?? "No customer"} • {showDate(quote.created_at)}
            {quote.valid_until ? ` • Valid until ${showDate(quote.valid_until)}` : ""}
          </p>
        </div>
        <PrintQuotationButton />
      </div>

      {quote.converted_to_invoice_id ? (
        <div className="rounded-lg p-3 text-xs bg-green-50 text-green-800 dark:bg-green-950/40 dark:text-green-300 print:hidden">
          Converted into bill{" "}
          {converted ? (
            <a href={`/receipt/${converted.id}`} className="font-semibold underline">{converted.invoice_number}</a>
          ) : (
            "(bill not found)"
          )}
          .
        </div>
      ) : expired ? (
        <div className="rounded-lg p-3 text-xs bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 print:hidden">
          This quotation has passed its valid-until date. You can still convert it if the customer agrees to the prices.
        </div>
      ) : null}

      <div className="bg-card border border-border rounded-lg p-4 space-y-3">
        <div className="hidden print:block">
          <h1 className="text-lg font-bold">QUOTATION {quote.invoice_number}</h1>
          <p className="text-xs">
            {org.name} • {showDate(quote.created_at)}
            {quote.valid_until ? ` • Valid until ${showDate(quote.valid_until)}` : ""}
          </p>
          <p className="text-xs">To: {quote.customers?.name ?? "—"}{quote.customers?.gst ? ` (GSTIN ${quote.customers.gst})` : ""}</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted text-left">
              <tr>
                <th className="px-3 py-2 text-foreground font-medium">Product</th>
                <th className="px-3 py-2 text-foreground font-medium text-right">Qty</th>
                <th className="px-3 py-2 text-foreground font-medium text-right">Rate (incl. GST)</th>
                <th className="px-3 py-2 text-foreground font-medium text-right">GST</th>
                <th className="px-3 py-2 text-foreground font-medium text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {lines.length === 0 ? (
                <tr><td colSpan={5} className="p-4 text-muted-foreground text-center">No items on this quotation.</td></tr>
              ) : (
                lines.map((l) => (
                  <tr key={l.id} className="border-t border-border">
                    <td className="px-3 py-1.5 text-foreground">{l.products?.name ?? "Product"} <span className="text-muted-foreground">({l.products?.sku ?? "—"})</span></td>
                    <td className="px-3 py-1.5 text-right text-foreground">{l.quantity}</td>
                    <td className="px-3 py-1.5 text-right text-foreground">{formatMoney(l.unit_price)}</td>
                    <td className="px-3 py-1.5 text-right text-muted-foreground">{l.tax_rate != null ? `${Number(l.tax_rate)}%` : "—"}</td>
                    <td className="px-3 py-1.5 text-right text-foreground">{formatMoney(l.total ?? Number(l.quantity) * Number(l.unit_price))}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-border pt-3 space-y-1 text-xs">
          <div className="flex justify-between"><span className="text-muted-foreground">Subtotal (incl. GST)</span><span className="text-foreground">{formatMoney(gross)}</span></div>
          {Number(quote.discount) > 0 && (
            <div className="flex justify-between"><span className="text-muted-foreground">Discount</span><span className="text-foreground">-{formatMoney(quote.discount)}</span></div>
          )}
          <div className="flex justify-between font-semibold text-sm text-foreground border-t border-border pt-1"><span>Total</span><span>{formatMoney(quote.total)}</span></div>
          <div className="flex justify-between text-[11px] text-muted-foreground">
            <span>Taxable value {formatMoney(quote.taxable_value ?? Number(quote.subtotal) - Number(quote.discount))}</span>
            <span>GST included {formatMoney(quote.tax)}</span>
          </div>
        </div>
        {quote.notes && <p className="text-xs text-muted-foreground border-t border-border pt-2">{quote.notes}</p>}
      </div>

      {!quote.converted_to_invoice_id && lines.length > 0 && (
        <div className="print:hidden">
          <ConvertButton quotationId={quote.id} total={Number(quote.total)} />
        </div>
      )}
    </div>
  );
}
