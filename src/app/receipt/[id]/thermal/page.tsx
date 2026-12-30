import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { withSavedDetails, withSavedProduct } from "@/lib/bill-details";
import UpiQr from "@/components/upi-qr";
import { getUpiDue } from "@/lib/upi-due";
import { showExact } from "@/lib/upi";
import ThermalPrintButton from "./thermal-print-button";
import { formatMoney, formatNumber, roundMoney } from "@/lib/money";

export default async function ThermalReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = createAdminClient();

  const { data: found } = await supabase
    .from("sales_invoices")
    .select("*, customers(name, phone), organizations(name, phone, logo_url, invoice_footer_text)")
    .eq("id", id)
    .single();

  if (!found) notFound();
  const invoice = withSavedDetails(found);

  const [{ data: rows }, { data: corrections }] = await Promise.all([
    supabase.from("sales_invoice_items").select("*, products(name)").eq("invoice_id", id),
    supabase.from("bill_versions").select("created_at").eq("invoice_id", id).order("version", { ascending: false }).limit(1),
  ]);
  const correctedOn = corrections?.[0]?.created_at as string | undefined;

  const items = (rows ?? []).map(withSavedProduct);
  const upi = await getUpiDue(supabase, found);
  const inclusive = items.some((i: any) => i.price_mode === "inclusive");

  return (
    <div className="light-only min-h-screen bg-slate-200 py-6 print:bg-white print:py-0 flex justify-center text-slate-900">
      <div className="w-[300px] bg-white p-3 text-xs font-mono print:w-full">
        <div className="text-center mb-2">
          {invoice.organizations?.logo_url && (
            <img src={invoice.organizations.logo_url} alt="Logo" className="h-10 mx-auto mb-1 object-contain" />
          )}
          <p className="font-bold">{invoice.organizations?.name}</p>
          <p>{invoice.organizations?.phone}</p>
        </div>
        <div className="border-t border-dashed border-black my-1" />
        <p>{invoice.type === "invoice" ? "Inv" : invoice.type === "sales_order" ? "Sales Order" : "QUOTATION"}: {invoice.invoice_number}</p>
        <p>{new Date(invoice.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
        {correctedOn && <p>Corrected: {new Date(correctedOn).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</p>}
        <p>Cust: {invoice.customers?.name ?? "Walk-in"}</p>
        <div className="border-t border-dashed border-black my-1" />
        {items.map((item: any) => (
          <div key={item.id} className="flex justify-between">
            <span>{item.products?.name} x{item.quantity}</span>
            <span>{formatNumber(item.total)}</span>
          </div>
        ))}
        <div className="border-t border-dashed border-black my-1" />
        <div className="flex justify-between"><span>{inclusive ? "Subtotal (incl. GST)" : "Subtotal"}</span><span>{formatNumber(invoice.subtotal)}</span></div>
        {Number(invoice.discount) > 0 && (
          <div className="flex justify-between"><span>Discount</span><span>-{formatNumber(invoice.discount)}</span></div>
        )}
        {!inclusive && (
          <div className="flex justify-between"><span>GST</span><span>{formatNumber(invoice.tax)}</span></div>
        )}
        {roundMoney(Number(invoice.round_off)) !== 0 && (
          <div className="flex justify-between"><span>Round Off</span><span>{formatNumber(invoice.round_off)}</span></div>
        )}
        <div className="flex justify-between font-bold"><span>TOTAL</span><span>{formatMoney(invoice.total)}</span></div>
        {inclusive && (
          <div className="flex justify-between text-[10px]"><span>GST included</span><span>{formatNumber(invoice.tax)}</span></div>
        )}
        <div className="border-t border-dashed border-black my-1" />
        {upi && (
          <div className="text-center my-2">
            <div className="flex justify-center"><UpiQr link={upi.link} size={150} label={`UPI QR for ${showExact(upi.amount)}`} /></div>
            <p className="font-bold">Balance due {showExact(upi.amount)}</p>
            <p className="text-[10px] break-all">{upi.upiId}</p>
          </div>
        )}
        {invoice.organizations?.invoice_footer_text && (
          <p className="text-center mt-1 text-[10px]">{invoice.organizations.invoice_footer_text}</p>
        )}
        <p className="text-center mt-2">Thank you!</p>
        <ThermalPrintButton />
      </div>
    </div>
  );
}