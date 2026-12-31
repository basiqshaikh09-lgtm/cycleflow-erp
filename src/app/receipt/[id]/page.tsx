import type React from "react";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { withSavedDetails, withSavedProduct } from "@/lib/bill-details";
import UpiQr from "@/components/upi-qr";
import { getUpiDue } from "@/lib/upi-due";
import { showExact } from "@/lib/upi";
import PrintBill from "./print-bill";
import BillA5 from "./bill-a5";
import EditBillButton from "./edit-bill-button";
import WhatsAppShareButton from "./whatsapp-share-button";
import { numberToWordsINR } from "@/lib/number-to-words";
import { formatMoney, formatNumber, roundMoney, splitGst } from "@/lib/money";

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = createAdminClient();

  const { data: found } = await supabase
    .from("sales_invoices")
    .select("*, customers(name, phone, email, address, gst, state), organizations(name, address, phone, gst_number, state, logo_url, invoice_footer_text)")
    .eq("id", id)
    .single();

  if (!found) {
    notFound();
  }
  const invoice = withSavedDetails(found);

  const [{ data: items }, { data: corrections }] = await Promise.all([
    supabase.from("sales_invoice_items").select("*, products(name, sku, hsn)").eq("invoice_id", id),
    supabase.from("bill_versions").select("created_at").eq("invoice_id", id).order("version", { ascending: false }).limit(1),
  ]);
  const correctedOn = corrections?.[0]?.created_at as string | undefined;

  // quotations and sales orders are stored with bills; they must never look like a tax invoice
  const isInvoice = invoice.type === "invoice";
  const docTitle = isInvoice ? "Tax Invoice" : invoice.type === "sales_order" ? "Sales Order" : invoice.type === "opening" ? "Opening Balance" : "Quotation";
  const docNoLabel = isInvoice ? "Invoice No" : invoice.type === "sales_order" ? "Order No" : "Quotation No";
  const lines = (items ?? []).map(withSavedProduct);
  const isInterState = invoice.is_inter_state === true;
  const upi = await getUpiDue(supabase, found);
  const inclusive = lines.some((l: any) => l.price_mode === "inclusive");
  const totalTax = roundMoney(Number(invoice.tax));
  const totalSplit = splitGst(totalTax);
  const taxableTotal =
    invoice.taxable_value != null
      ? Number(invoice.taxable_value)
      : Number(invoice.subtotal) - Number(invoice.discount);
  const cols = isInterState ? 7 : 8;

  const enrichedLines = lines.map((item: any) => {
    const lineTax = roundMoney(Number(item.tax_amount ?? 0));
    const taxable = item.taxable_amount != null ? Number(item.taxable_amount) : Number(item.total);
    const amount = Number(item.total); // quantity x rate; the bill discount is shown on its own line below
    return { ...item, lineTax, taxable, amount, split: splitGst(lineTax) };
  });

  const cell = "border border-black p-1";
  // On a phone the bill shows 5 columns (S.No, item, qty, rate, amount) so nothing has to be
  // slid sideways; HSN and GST go under the item name. Bigger screens and print show every column.
  const wide = "hidden sm:table-cell print:table-cell";
  const labelCell = (text: React.ReactNode) => (
    <>
      <td className={`${cell} ${wide}`} colSpan={cols}>{text}</td>
      <td className={`${cell} sm:hidden print:hidden`} colSpan={4}>{text}</td>
    </>
  );

  return (
    <div className="light-only min-h-screen print:min-h-0 bg-slate-100 py-4 sm:py-8 print:bg-white print:py-0 text-slate-900">
      <div className="bill-a4-frame max-w-3xl mx-auto px-2 sm:px-0">
        <div className="mb-4 print:hidden flex flex-wrap gap-2 justify-center">
          <PrintBill />
          {isInvoice && <EditBillButton invoiceId={invoice.id} orgId={invoice.organization_id} />}
          <WhatsAppShareButton
            invoiceId={invoice.id}
            customerPhone={found.customers?.phone ?? invoice.customers?.phone}
            invoiceNumber={invoice.invoice_number}
            total={Number(invoice.total)}
            shopName={invoice.organizations?.name}
            docName={isInvoice ? "bill" : docTitle.toLowerCase()}
          />
        </div>

        <div className="bill-a4 bg-white border-2 border-black print:border p-3 sm:p-6 text-xs sm:text-sm">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b-2 border-black pb-3 mb-3">
            <div className="flex items-start gap-3 min-w-0">
              {invoice.organizations?.logo_url && (
                <img
                  src={invoice.organizations.logo_url}
                  alt=""
                  className="h-16 w-16 sm:h-20 sm:w-20 object-contain shrink-0"
                />
              )}
              <div className="min-w-0">
                <p className="font-bold text-base sm:text-xl leading-tight">{invoice.organizations?.name}</p>
                {invoice.organizations?.address && <p>{invoice.organizations.address}</p>}
                {invoice.organizations?.phone && <p>Ph: {invoice.organizations.phone}</p>}
                {invoice.organizations?.gst_number && <p className="font-semibold">GSTIN: {invoice.organizations.gst_number}</p>}
              </div>
            </div>
            <div className="sm:text-right shrink-0">
              <h1 className="text-base sm:text-lg font-bold uppercase tracking-wide mb-1">{docTitle}</h1>
              <p>{docNoLabel}: <span className="font-semibold">{invoice.invoice_number}</span></p>
              <p>Date: {new Date(invoice.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
              {correctedOn && <p>Corrected on: {new Date(correctedOn).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</p>}
              {isInvoice ? (
                <p>Payment Mode: <span className="capitalize">{invoice.payment_method}</span></p>
              ) : invoice.valid_until ? (
                <p>Valid until: {new Date(invoice.valid_until).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
              ) : null}
            </div>
          </div>

          <div className="border-b border-black pb-3 mb-3">
            <p className="font-semibold">Bill To:</p>
            <p>{invoice.customers?.name ?? "Walk-in Customer"}</p>
            {invoice.customers?.address && <p>{invoice.customers.address}</p>}
            {invoice.customers?.phone && <p>Ph: {invoice.customers.phone}</p>}
            {invoice.customers?.gst && <p>GSTIN: {invoice.customers.gst}</p>}
            {invoice.place_of_supply && (
              <p className="mt-1"><span className="font-semibold">Place of Supply:</span> {invoice.place_of_supply}</p>
            )}
          </div>

          <div className="overflow-x-auto -mx-3 px-3 sm:mx-0 sm:px-0">
            <table className="w-full border-collapse mb-3 text-[11px] sm:text-xs print:text-xs">
              <thead>
                <tr className="border-2 border-black">
                  <th className={cell}>S.No</th>
                  <th className={`${cell} text-left`}>Particulars</th>
                  <th className={`${cell} ${wide}`}>HSN</th>
                  <th className={cell}>Qty</th>
                  <th className={cell}>{inclusive ? <>Rate<span className="hidden sm:inline print:inline"> (incl. GST)</span></> : "Rate"}</th>
                  <th className={`${cell} ${wide}`}>GST%</th>
                  {isInterState ? (
                    <th className={`${cell} ${wide}`}>IGST</th>
                  ) : (
                    <>
                      <th className={`${cell} ${wide}`}>CGST</th>
                      <th className={`${cell} ${wide}`}>SGST</th>
                    </>
                  )}
                  <th className={cell}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {enrichedLines.map((item: any, i: number) => (
                  <tr key={item.id} className="border border-black">
                    <td className={`${cell} text-center`}>{i + 1}</td>
                    <td className={cell}>
                      {item.products?.name}
                      <div className="text-[10px] text-slate-500">{item.products?.sku}</div>
                      <div className="text-[10px] text-slate-500 sm:hidden print:hidden">
                        HSN {item.products?.hsn ?? "-"} · GST {item.tax_rate ?? "-"}%
                        {isInterState ? ` · IGST ${formatNumber(item.lineTax)}` : ` · CGST ${formatNumber(item.split.cgst)} · SGST ${formatNumber(item.split.sgst)}`}
                      </div>
                    </td>
                    <td className={`${cell} text-center ${wide}`}>{item.products?.hsn ?? "-"}</td>
                    <td className={`${cell} text-center`}>{item.quantity}</td>
                    <td className={`${cell} text-right`}>{formatNumber(item.unit_price)}</td>
                    <td className={`${cell} text-center ${wide}`}>{item.tax_rate ?? "-"}</td>
                    {isInterState ? (
                      <td className={`${cell} text-right ${wide}`}>{formatNumber(item.lineTax)}</td>
                    ) : (
                      <>
                        <td className={`${cell} text-right ${wide}`}>{formatNumber(item.split.cgst)}</td>
                        <td className={`${cell} text-right ${wide}`}>{formatNumber(item.split.sgst)}</td>
                      </>
                    )}
                    <td className={`${cell} text-right`}>{formatNumber(item.amount)}</td>
                  </tr>
                ))}

                <tr className="border-2 border-black font-semibold">
                  {labelCell(inclusive ? "Subtotal (incl. GST)" : "Subtotal")}
                  <td className={`${cell} text-right`}>{formatNumber(invoice.subtotal)}</td>
                </tr>
                {Number(invoice.discount) > 0 && (
                  <tr className="border border-black">
                    {labelCell("Discount")}
                    <td className={`${cell} text-right`}>-{formatNumber(invoice.discount)}</td>
                  </tr>
                )}
                {!inclusive && (isInterState ? (
                  <tr className="border border-black">
                    {labelCell("IGST")}
                    <td className={`${cell} text-right`}>{formatNumber(totalTax)}</td>
                  </tr>
                ) : (
                  <>
                    <tr className="border border-black">
                      {labelCell("CGST")}
                      <td className={`${cell} text-right`}>{formatNumber(totalSplit.cgst)}</td>
                    </tr>
                    <tr className="border border-black">
                      {labelCell("SGST")}
                      <td className={`${cell} text-right`}>{formatNumber(totalSplit.sgst)}</td>
                    </tr>
                  </>
                ))}
                {roundMoney(Number(invoice.round_off)) !== 0 && (
                  <tr className="border border-black">
                    {labelCell("Round Off")}
                    <td className={`${cell} text-right`}>{formatNumber(invoice.round_off)}</td>
                  </tr>
                )}
                <tr className="border-2 border-black font-bold text-sm sm:text-base">
                  {labelCell("Grand Total")}
                  <td className={`${cell} text-right`}>{formatMoney(invoice.total)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {inclusive && (
            <div className="border border-black p-2 mb-3">
              <p className="font-semibold mb-1">GST included in the total</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                <p>Taxable value: {formatMoney(taxableTotal)}</p>
                {isInterState ? (
                  <p>IGST: {formatMoney(totalTax)}</p>
                ) : (
                  <>
                    <p>CGST: {formatMoney(totalSplit.cgst)}</p>
                    <p>SGST: {formatMoney(totalSplit.sgst)}</p>
                  </>
                )}
                <p>Total GST: {formatMoney(totalTax)}</p>
              </div>
            </div>
          )}

          <div className="border border-black p-2 mb-3">
            <p className="font-semibold">Amount in Words:</p>
            <p>{numberToWordsINR(roundMoney(Number(invoice.total)))}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm mb-6">
            {isInvoice ? (
              <div>
                <p>Amount Paid: {formatMoney(invoice.amount_paid)}</p>
                {Number(invoice.amount_due) > 0 && (
                  <p className="font-semibold">Balance Due: {formatMoney(invoice.amount_due)}</p>
                )}
              </div>
            ) : (
              <p className="font-semibold">This is a {docTitle.toLowerCase()}, not a tax invoice. Prices include GST.</p>
            )}
          </div>

          {upi && (
            <div className="border border-black p-3 mb-3 flex flex-col sm:flex-row print:flex-row items-center gap-3 text-center sm:text-left print:text-left">
              <UpiQr link={upi.link} size={130} label={`UPI QR for ${showExact(upi.amount)}`} />
              <div className="min-w-0">
                <p className="font-semibold">Pay the balance of {showExact(upi.amount)} by UPI</p>
                <p className="text-xs break-all">{upi.upiId}</p>
                <p className="text-xs text-slate-600">The shop updates this bill after it checks the payment. Don&apos;t pay twice.</p>
                <a href={upi.link} className="sm:hidden print:hidden inline-block mt-2 bg-green-700 text-white rounded-lg px-4 py-2 text-sm font-medium">Pay {showExact(upi.amount)}</a>
              </div>
            </div>
          )}

          {invoice.organizations?.invoice_footer_text && (
            <div className="border-t border-black pt-2 mb-4 text-[10px] sm:text-xs">
              {invoice.organizations.invoice_footer_text}
            </div>
          )}

          <div className="flex justify-between items-end pt-4">
            <p className="text-[10px] sm:text-xs text-slate-500">This is a computer generated invoice.</p>
            <div className="text-center">
              <p className="border-t border-black pt-1 mt-8 text-xs sm:text-sm">Authorized Signatory</p>
            </div>
          </div>
        </div>
      </div>
      <BillA5 invoice={invoice} lines={enrichedLines} title={docTitle} noLabel={docNoLabel} isInvoice={isInvoice} isInterState={isInterState} inclusive={inclusive} taxableTotal={taxableTotal} totalTax={totalTax} totalSplit={totalSplit} correctedOn={correctedOn} upi={upi} />
    </div>
  );
}