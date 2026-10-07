import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import PrintButton from "./print-button";
import WhatsAppShareButton from "./whatsapp-share-button";
import { numberToWordsINR } from "@/lib/number-to-words";

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = createAdminClient();

  const { data: invoice } = await supabase
    .from("sales_invoices")
    .select("*, customers(name, phone, email, address, gst, state), organizations(name, address, phone, gst_number, state, logo_url, invoice_footer_text)")
    .eq("id", id)
    .single();

  if (!invoice) {
    notFound();
  }

  const { data: items } = await supabase
    .from("sales_invoice_items")
    .select("*, products(name, sku, hsn)")
    .eq("invoice_id", id);

  const lines = items ?? [];
  const subtotal = Number(invoice.subtotal);
  const totalTax = Number(invoice.tax);
  const isInterState = invoice.is_inter_state === true;

  const enrichedLines = lines.map((item: any) => {
    const lineTax = Number(item.tax_amount ?? 0);
    return isInterState
      ? { ...item, gstPercent: item.tax_rate, igst: lineTax }
      : { ...item, gstPercent: item.tax_rate, cgst: lineTax / 2, sgst: lineTax / 2 };
  });

  return (
    <div className="min-h-screen bg-slate-100 py-4 sm:py-8 print:bg-white print:py-0 text-slate-900">
      <div className="max-w-3xl mx-auto px-2 sm:px-0">
        <div className="mb-4 print:hidden flex gap-2 justify-center">
          <PrintButton />
          <WhatsAppShareButton
            customerPhone={invoice.customers?.phone}
            invoiceNumber={invoice.invoice_number}
            total={Number(invoice.total)}
          />
        </div>

        <div className="bg-white border-2 border-black print:border p-3 sm:p-6 text-xs sm:text-sm">
          <div className="text-center border-b-2 border-black pb-3 mb-3">
            {invoice.organizations?.logo_url && (
              <img src={invoice.organizations.logo_url} alt="Logo" className="h-12 mx-auto mb-2 object-contain" />
            )}
            <h1 className="text-base sm:text-lg font-bold uppercase">TAX INVOICE</h1>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 border-b border-black pb-3 mb-3">
            <div>
              <p className="font-bold">{invoice.organizations?.name}</p>
              <p>{invoice.organizations?.address}</p>
              <p>Ph: {invoice.organizations?.phone}</p>
              {invoice.organizations?.gst_number && <p>GSTIN: {invoice.organizations.gst_number}</p>}
            </div>
            <div className="sm:text-right">
              <p>Invoice No: <span className="font-semibold">{invoice.invoice_number}</span></p>
              <p>Date: {new Date(invoice.created_at).toLocaleDateString()}</p>
              <p>Payment Mode: <span className="capitalize">{invoice.payment_method}</span></p>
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
            <table className="w-full border-collapse mb-3 min-w-[560px]">
              <thead>
                <tr className="border-2 border-black">
                  <th className="border border-black p-1">S.No</th>
                  <th className="border border-black p-1 text-left">Particulars</th>
                  <th className="border border-black p-1">HSN</th>
                  <th className="border border-black p-1">Qty</th>
                  <th className="border border-black p-1">Rate</th>
                  <th className="border border-black p-1">GST%</th>
                  {isInterState ? (
                    <th className="border border-black p-1">IGST</th>
                  ) : (
                    <>
                      <th className="border border-black p-1">CGST</th>
                      <th className="border border-black p-1">SGST</th>
                    </>
                  )}
                  <th className="border border-black p-1">Amount</th>
                </tr>
              </thead>
              <tbody>
                {enrichedLines.map((item: any, i: number) => (
                  <tr key={item.id} className="border border-black">
                    <td className="border border-black p-1 text-center">{i + 1}</td>
                    <td className="border border-black p-1">
                      {item.products?.name}
                      <div className="text-[10px] text-slate-500">{item.products?.sku}</div>
                    </td>
                    <td className="border border-black p-1 text-center">{item.products?.hsn ?? "-"}</td>
                    <td className="border border-black p-1 text-center">{item.quantity}</td>
                    <td className="border border-black p-1 text-right">{Number(item.unit_price).toFixed(2)}</td>
                    <td className="border border-black p-1 text-center">{item.gstPercent ?? "-"}</td>
                    {isInterState ? (
                      <td className="border border-black p-1 text-right">{item.igst.toFixed(2)}</td>
                    ) : (
                      <>
                        <td className="border border-black p-1 text-right">{item.cgst.toFixed(2)}</td>
                        <td className="border border-black p-1 text-right">{item.sgst.toFixed(2)}</td>
                      </>
                    )}
                    <td className="border border-black p-1 text-right">{Number(item.total).toFixed(2)}</td>
                  </tr>
                ))}
                <tr className="border-2 border-black font-semibold">
                  <td className="border border-black p-1" colSpan={isInterState ? 7 : 8}>Subtotal</td>
                  <td className="border border-black p-1 text-right">{subtotal.toFixed(2)}</td>
                </tr>
                {Number(invoice.discount) > 0 && (
                  <tr className="border border-black">
                    <td className="border border-black p-1" colSpan={isInterState ? 7 : 8}>Discount</td>
                    <td className="border border-black p-1 text-right">-{Number(invoice.discount).toFixed(2)}</td>
                  </tr>
                )}
                <tr className="border border-black">
                  <td className="border border-black p-1" colSpan={isInterState ? 7 : 8}>Total Tax</td>
                  <td className="border border-black p-1 text-right">{totalTax.toFixed(2)}</td>
                </tr>
                {Number(invoice.round_off) !== 0 && (
                  <tr className="border border-black">
                    <td className="border border-black p-1" colSpan={isInterState ? 7 : 8}>Round Off</td>
                    <td className="border border-black p-1 text-right">{Number(invoice.round_off) > 0 ? "+" : ""}{Number(invoice.round_off).toFixed(2)}</td>
                  </tr>
                )}
                <tr className="border-2 border-black font-bold text-sm sm:text-base">
                  <td className="border border-black p-1" colSpan={isInterState ? 7 : 8}>Grand Total</td>
                  <td className="border border-black p-1 text-right">₹{Number(invoice.total).toFixed(2)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="border border-black p-2 mb-3">
            <p className="font-semibold">Amount in Words:</p>
            <p>{numberToWordsINR(Number(invoice.total))}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm mb-6">
            <div>
              <p>Amount Paid: ₹{Number(invoice.amount_paid).toFixed(2)}</p>
              {Number(invoice.amount_due) > 0 && (
                <p className="font-semibold">Balance Due: ₹{Number(invoice.amount_due).toFixed(2)}</p>
              )}
            </div>
          </div>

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
    </div>
  );
}