import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatMoney } from "@/lib/money";
import { repairTotals } from "@/lib/repair-totals";

export default async function RepairInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = createAdminClient();

  const { data: ticket } = await supabase
    .from("repair_tickets")
    .select("*, customers(name, phone, address), employees(name), organizations(name, address, phone, gst_number, logo_url, invoice_footer_text)")
    .eq("id", id)
    .single();

  if (!ticket) notFound();

  const { data: parts } = await supabase
    .from("repair_parts")
    .select("*, products(name, sku)")
    .eq("repair_id", id);

  const warrantyUntil = ticket.warranty_days
    ? new Date(new Date(ticket.created_at).getTime() + ticket.warranty_days * 86400000)
    : null;

  const t = repairTotals(ticket);

  return (
    <div className="light-only min-h-screen bg-slate-100 py-8 print:bg-white print:py-0 flex justify-center text-slate-900">
      <div className="max-w-md w-full bg-white border-2 border-black p-6 text-sm">
        <div className="text-center border-b-2 border-black pb-2 mb-2">
          {ticket.organizations?.logo_url && (
            <img src={ticket.organizations.logo_url} alt="Logo" className="h-12 mx-auto mb-2 object-contain" />
          )}
          <h1 className="font-bold uppercase">Repair Service Invoice</h1>
        </div>
        <p className="font-bold">{ticket.organizations?.name}</p>
        <p>{ticket.organizations?.address}</p>
        <p>Ph: {ticket.organizations?.phone}</p>
        {ticket.organizations?.gst_number && <p>GSTIN: {ticket.organizations.gst_number}</p>}

        <div className="border-t border-black my-2 pt-2">
          <p>Customer: {ticket.customers?.name}</p>
          <p>Phone: {ticket.customers?.phone}</p>
          <p>Mechanic: {ticket.employees?.name ?? "Unassigned"}</p>
          <p>Date: {new Date(ticket.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
        </div>

        <div className="border-t border-black my-2 pt-2">
          <p className="font-semibold">Problem:</p>
          <p>{ticket.problem}</p>
        </div>

        {parts && parts.length > 0 && (
          <div className="border-t border-black my-2 pt-2">
            <p className="font-semibold mb-1">Parts Used:</p>
            {parts.map((p: any) => (
              <div key={p.id} className="flex justify-between">
                <span>{p.products?.name} x{p.quantity}</span>
                <span>{formatMoney(Number(p.cost) * p.quantity)}</span>
              </div>
            ))}
          </div>
        )}

        <div className="border-t border-black my-2 pt-2 space-y-1">
          <div className="flex justify-between"><span>Parts</span><span>{formatMoney(t.parts)}</span></div>
          <div className="flex justify-between"><span>Labour</span><span>{formatMoney(t.labour)}</span></div>
          {t.discount > 0 && <div className="flex justify-between"><span>Discount</span><span>-{formatMoney(t.discount)}</span></div>}
          {!t.inclusive && <div className="flex justify-between"><span>GST ({ticket.tax_percent ?? 18}%)</span><span>{formatMoney(t.tax)}</span></div>}
          <div className="flex justify-between font-bold text-base border-t border-black pt-1"><span>Total</span><span>{formatMoney(t.total)}</span></div>
          {t.inclusive && <p className="text-xs text-slate-600">Includes GST ({ticket.tax_percent ?? 18}%): {formatMoney(t.tax)}</p>}
        </div>

        {warrantyUntil && (
          <div className="border-t border-black my-2 pt-2 text-xs text-slate-600">
            Warranty valid until {warrantyUntil.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} ({ticket.warranty_days} days)
          </div>
        )}

        {ticket.organizations?.invoice_footer_text && (
          <div className="border-t border-black mt-2 pt-2 text-[10px] text-slate-600">
            {ticket.organizations.invoice_footer_text}
          </div>
        )}
      </div>
    </div>
  );
}