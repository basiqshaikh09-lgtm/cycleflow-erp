import { notFound } from "next/navigation";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import PrintButton from "./print-button";

export default async function PurchaseBillPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, org, role } = await getCurrentOrg();
  if (!canAccess(role, "Purchases")) notFound();

  const { data: invoice } = await supabase
    .from("purchase_invoices")
    .select("*, suppliers(name, phone, gst, address)")
    .eq("id", id)
    .eq("organization_id", org.id)
    .single();

  if (!invoice) notFound();
  // the supplier's details as they were when this bill was entered
  if (invoice.bill_from) invoice.suppliers = { ...(invoice.suppliers ?? {}), ...invoice.bill_from };

  const { data: items } = await supabase
    .from("purchase_invoice_items")
    .select("*, products(name, sku, hsn)")
    .eq("purchase_invoice_id", id);

  const isInterState = invoice.is_inter_state === true;
  const lines = items ?? [];

  const enrichedLines = lines.map((item: any) => {
    const lineTax = Number(item.tax_amount ?? 0);
    return isInterState ? { ...item, igst: lineTax } : { ...item, cgst: lineTax / 2, sgst: lineTax / 2 };
  });

  return (
    <div className="light-only min-h-screen bg-slate-100 py-4 sm:py-8 print:bg-white print:py-0 text-slate-900">
      <div className="max-w-3xl mx-auto px-2 sm:px-0">
        <div className="mb-4 print:hidden flex justify-center">
          <PrintButton />
        </div>

        <div className="bg-white border-2 border-black print:border p-3 sm:p-6 text-xs sm:text-sm">
          <div className="text-center border-b-2 border-black pb-3 mb-3">
            <h1 className="text-base sm:text-lg font-bold uppercase">Purchase Bill (Internal Record)</h1>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 border-b border-black pb-3 mb-3">
            <div>
              <p className="font-bold">Billed From:</p>
              <p>{invoice.suppliers?.name ?? "—"}</p>
              <p>{invoice.suppliers?.address ?? ""}</p>
              <p>Ph: {invoice.suppliers?.phone ?? "—"}</p>
              {invoice.suppliers?.gst && <p>GSTIN: {invoice.suppliers.gst}</p>}
            </div>
            <div className="sm:text-right">
              <p>Purchase No: <span className="font-semibold">{invoice.invoice_number}</span></p>
              <p>Date: {new Date(invoice.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
              <p>Payment Mode: <span className="capitalize">{invoice.payment_method}</span></p>
              {invoice.place_of_supply && <p>Place of Supply: {invoice.place_of_supply}</p>}
            </div>
          </div>

          <div className="overflow-x-auto -mx-3 px-3 sm:mx-0 sm:px-0">
            <table className="w-full border-collapse mb-3 min-w-[500px]">
              <thead>
                <tr className="border-2 border-black">
                  <th className="border border-black p-1">S.No</th>
                  <th className="border border-black p-1 text-left">Particulars</th>
                  <th className="border border-black p-1">HSN</th>
                  <th className="border border-black p-1">Qty</th>
                  <th className="border border-black p-1">Cost</th>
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
                    <td className="border border-black p-1 text-right">{Number(item.unit_cost).toFixed(0)}</td>
                    <td className="border border-black p-1 text-center">{item.tax_rate ?? "-"}</td>
                    {isInterState ? (
                      <td className="border border-black p-1 text-right">{item.igst.toFixed(0)}</td>
                    ) : (
                      <>
                        <td className="border border-black p-1 text-right">{item.cgst.toFixed(0)}</td>
                        <td className="border border-black p-1 text-right">{item.sgst.toFixed(0)}</td>
                      </>
                    )}
                    <td className="border border-black p-1 text-right">{Number(item.total).toFixed(0)}</td>
                  </tr>
                ))}
                <tr className="border-2 border-black font-semibold">
                  <td className="border border-black p-1" colSpan={isInterState ? 7 : 8}>Subtotal</td>
                  <td className="border border-black p-1 text-right">{Number(invoice.subtotal).toFixed(0)}</td>
                </tr>
                {Number(invoice.discount) > 0 && (
                  <tr className="border border-black">
                    <td className="border border-black p-1" colSpan={isInterState ? 7 : 8}>Discount</td>
                    <td className="border border-black p-1 text-right">-{Number(invoice.discount).toFixed(0)}</td>
                  </tr>
                )}
                <tr className="border border-black">
                  <td className="border border-black p-1" colSpan={isInterState ? 7 : 8}>Total Tax</td>
                  <td className="border border-black p-1 text-right">{Number(invoice.tax).toFixed(0)}</td>
                </tr>
                <tr className="border-2 border-black font-bold text-sm sm:text-base">
                  <td className="border border-black p-1" colSpan={isInterState ? 7 : 8}>Grand Total</td>
                  <td className="border border-black p-1 text-right">₹{Number(invoice.total).toFixed(0)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm mb-6">
            <div>
              <p>Amount Paid: ₹{Number(invoice.amount_paid).toFixed(0)}</p>
              {Number(invoice.amount_due) > 0 && <p className="font-semibold">Balance Due: ₹{Number(invoice.amount_due).toFixed(0)}</p>}
            </div>
          </div>

          <p className="text-[10px] sm:text-xs text-slate-500">
            Internal record generated by CycleFlow ERP from data entered for this purchase — not a document issued by the supplier.
          </p>
        </div>
      </div>
    </div>
  );
}