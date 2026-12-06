import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function ThermalReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = createAdminClient();

  const { data: invoice } = await supabase
    .from("sales_invoices")
    .select("*, customers(name, phone), organizations(name, phone, logo_url, invoice_footer_text)")
    .eq("id", id)
    .single();

  if (!invoice) notFound();

  const { data: items } = await supabase
    .from("sales_invoice_items")
    .select("*, products(name)")
    .eq("invoice_id", id);

  return (
    <div className="min-h-screen bg-slate-200 py-6 print:bg-white print:py-0 flex justify-center text-slate-900">
      <div className="w-[300px] bg-white p-3 text-xs font-mono print:w-full">
        <div className="text-center mb-2">
          {invoice.organizations?.logo_url && (
            <img src={invoice.organizations.logo_url} alt="Logo" className="h-10 mx-auto mb-1 object-contain" />
          )}
          <p className="font-bold">{invoice.organizations?.name}</p>
          <p>{invoice.organizations?.phone}</p>
        </div>
        <div className="border-t border-dashed border-black my-1" />
        <p>Inv: {invoice.invoice_number}</p>
        <p>{new Date(invoice.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
        <p>Cust: {invoice.customers?.name ?? "Walk-in"}</p>
        <div className="border-t border-dashed border-black my-1" />
        {items?.map((item: any) => (
          <div key={item.id} className="flex justify-between">
            <span>{item.products?.name} x{item.quantity}</span>
            <span>{Number(item.total).toFixed(0)}</span>
          </div>
        ))}
        <div className="border-t border-dashed border-black my-1" />
        <div className="flex justify-between"><span>Subtotal</span><span>{Number(invoice.subtotal).toFixed(0)}</span></div>
        <div className="flex justify-between"><span>Discount</span><span>-{Number(invoice.discount).toFixed(0)}</span></div>
        <div className="flex justify-between"><span>Tax</span><span>{Number(invoice.tax).toFixed(0)}</span></div>
        {Number(invoice.round_off) !== 0 && (
          <div className="flex justify-between"><span>Round Off</span><span>{Number(invoice.round_off) > 0 ? "+" : ""}{Number(invoice.round_off).toFixed(0)}</span></div>
        )}
        <div className="flex justify-between font-bold"><span>TOTAL</span><span>₹{Number(invoice.total).toFixed(0)}</span></div>
        <div className="border-t border-dashed border-black my-1" />
        {invoice.organizations?.invoice_footer_text && (
          <p className="text-center mt-1 text-[10px]">{invoice.organizations.invoice_footer_text}</p>
        )}
        <p className="text-center mt-2">Thank you!</p>
        <button
          onClick={() => window.print()}
          className="w-full bg-black text-white rounded p-2 mt-3 print:hidden"
        >
          Print
        </button>
      </div>
    </div>
  );
}