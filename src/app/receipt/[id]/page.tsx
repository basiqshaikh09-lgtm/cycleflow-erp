import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import PrintButton from "./print-button";

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: invoice } = await supabase
    .from("sales_invoices")
    .select("*, customers(name, phone, email), organizations(name, address, phone)")
    .eq("id", id)
    .single();

  if (!invoice) {
    notFound();
  }

  const { data: items } = await supabase
    .from("sales_invoice_items")
    .select("*, products(name, sku)")
    .eq("invoice_id", id);

  return (
    <div className="min-h-screen bg-slate-100 py-8 print:bg-white print:py-0">
      <div className="max-w-md mx-auto">
        <div className="mb-4 print:hidden">
          <PrintButton />
        </div>

        <div className="bg-white rounded-xl border p-8 print:border-0 print:rounded-none">
          <div className="text-center mb-6">
            <h1 className="text-xl font-bold">
              {invoice.organizations?.name ?? "CycleStack ERP"}
            </h1>
            <p className="text-sm text-slate-500">
              {invoice.organizations?.address}
            </p>
            <p className="text-sm text-slate-500">
              {invoice.organizations?.phone}
            </p>
          </div>

          <div className="border-t border-b py-3 mb-4 text-sm space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-500">Invoice #</span>
              <span className="font-medium">{invoice.invoice_number}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Date</span>
              <span>{new Date(invoice.created_at).toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Customer</span>
              <span>{invoice.customers?.name ?? "Walk-in"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Payment Method</span>
              <span className="capitalize">{invoice.payment_method}</span>
            </div>
          </div>

          <table className="w-full text-sm mb-4">
            <thead>
              <tr className="text-left border-b">
                <th className="pb-2">Item</th>
                <th className="pb-2">Qty</th>
                <th className="pb-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {items?.map((item: any) => (
                <tr key={item.id} className="border-b">
                  <td className="py-2">
                    {item.products?.name}
                    <div className="text-xs text-slate-400">
                      {item.products?.sku}
                    </div>
                  </td>
                  <td className="py-2">{item.quantity}</td>
                  <td className="py-2 text-right">₹{item.total}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Subtotal</span>
              <span>₹{invoice.subtotal}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Discount</span>
              <span>-₹{invoice.discount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Tax</span>
              <span>+₹{invoice.tax}</span>
            </div>
            <div className="flex justify-between font-bold text-base border-t pt-2 mt-2">
              <span>Total</span>
              <span>₹{invoice.total}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Paid</span>
              <span>₹{invoice.amount_paid}</span>
            </div>
            {invoice.amount_due > 0 && (
              <div className="flex justify-between text-red-600 font-medium">
                <span>Due</span>
                <span>₹{invoice.amount_due}</span>
              </div>
            )}
          </div>

          <p className="text-center text-xs text-slate-400 mt-6">
            Thank you for your business!
          </p>
        </div>
      </div>
    </div>
  );
}