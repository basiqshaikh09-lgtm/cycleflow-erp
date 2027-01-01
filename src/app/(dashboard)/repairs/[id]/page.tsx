import { notFound } from "next/navigation";
import { createElement } from "react";
import { getCurrentOrg } from "@/lib/get-current-org";
import { fetchAll } from "@/lib/fetch-all";
import { formatMoney } from "@/lib/money";
import { repairTotals } from "@/lib/repair-totals";
import { canAccess } from "@/lib/permissions";
import RepairActions from "./repair-actions";

export default async function RepairDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, org, role } = await getCurrentOrg();
  if (!canAccess(role, "Repairs")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to Repairs.</p></div>;
  }

  // all at the same time, instead of one after the other
  const [{ data: ticket }, { data: parts }, { data: logs }, products] = await Promise.all([
    supabase
      .from("repair_tickets")
      .select("*, customers(name, phone), employees(name)")
      .eq("id", id)
      .eq("organization_id", org.id)
      .single(),
    supabase.from("repair_parts").select("*, products(name, sku)").eq("repair_id", id),
    supabase.from("repair_status_logs").select("*").eq("repair_id", id).order("created_at", { ascending: false }),
    fetchAll<{ id: string; name: string; sku: string; selling_price: number; stock: number }>((from, to) =>
      supabase.from("products").select("id, name, sku, selling_price, stock").eq("organization_id", org.id).order("name").order("id").range(from, to)
    ),
  ]);

  if (!ticket) notFound();

  const t = repairTotals(ticket);

  const invoiceLink = createElement(
    "a",
    { href: `/receipt/repair/${ticket.id}`, target: "_blank", rel: "noopener noreferrer", className: "text-brand text-xs font-medium" },
    "View Service Invoice"
  );

  return (
    <div className="max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-foreground">Repair Ticket</h1>
          <p className="text-muted-foreground text-xs">{ticket.customers?.name} • {ticket.customers?.phone}</p>
        </div>
        {invoiceLink}
      </div>

      <div className="bg-card border border-border rounded-lg p-4 space-y-2">
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div><span className="text-muted-foreground block">Cycle Details</span><span className="text-foreground">{ticket.cycle_details ?? "—"}</span></div>
          <div><span className="text-muted-foreground block">Mechanic</span><span className="text-foreground">{ticket.employees?.name ?? "Unassigned"}</span></div>
          <div><span className="text-muted-foreground block">Estimated Cost</span><span className="text-foreground">{ticket.estimated_cost != null ? `₹${ticket.estimated_cost}` : "—"}</span></div>
          <div><span className="text-muted-foreground block">Labour{t.inclusive ? " (incl. GST)" : ""}</span><span className="text-foreground">{formatMoney(t.labour)}</span></div>
          <div><span className="text-muted-foreground block">Parts{t.inclusive ? " (incl. GST)" : ""}</span><span className="text-foreground">{formatMoney(t.parts)}</span></div>
          <div><span className="text-muted-foreground block">Discount</span><span className="text-foreground">{t.discount > 0 ? `-${formatMoney(t.discount)}` : "—"}</span></div>
          <div><span className="text-muted-foreground block">{t.inclusive ? "GST inside the total" : "GST added"} ({ticket.tax_percent ?? 18}%)</span><span className="text-foreground">{formatMoney(t.tax)}</span></div>
          <div><span className="text-muted-foreground block">Customer pays</span><span className="font-semibold text-foreground">{formatMoney(t.total)}</span></div>
          {ticket.warranty_days > 0 && (
            <div><span className="text-muted-foreground block">Warranty</span><span className="text-foreground">{ticket.warranty_days} days</span></div>
          )}
        </div>
        <div><span className="text-muted-foreground block text-xs">Problem</span><p className="text-xs text-foreground">{ticket.problem}</p></div>
      </div>

      <RepairActions
        repairId={ticket.id}
        organizationId={org.id}
        currentStatus={ticket.status}
        currentTaxPercent={ticket.tax_percent ?? 18}
        products={products}
        inclusive={t.inclusive}
        currentDiscount={t.discount}
        gross={t.gross}
        canDiscount={canAccess(role, "Sales")}
      />

      <div className="bg-card border border-border rounded-lg overflow-hidden">
        <h2 className="text-xs font-semibold px-3 py-2 border-b border-border text-foreground">Parts Used</h2>
        {!parts || parts.length === 0 ? (
          <p className="p-4 text-muted-foreground text-xs">No parts recorded yet.</p>
        ) : (
          <table className="w-full text-xs">
            <thead className="bg-muted text-left">
              <tr>
                <th className="px-3 py-2 text-foreground font-medium">Product</th>
                <th className="px-3 py-2 text-foreground font-medium">Qty</th>
                <th className="px-3 py-2 text-foreground font-medium">Price each</th>
                <th className="px-3 py-2 text-foreground font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {parts.map((p: any) => (
                <tr key={p.id} className="border-t border-border">
                  <td className="px-3 py-1.5 text-foreground">{p.products?.name} <span className="text-muted-foreground">({p.products?.sku})</span></td>
                  <td className="px-3 py-1.5 text-foreground">{p.quantity}</td>
                  <td className="px-3 py-1.5 text-foreground">₹{p.cost}</td>
                  <td className="px-3 py-1.5 text-foreground">{formatMoney(Number(p.cost) * p.quantity)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="bg-card border border-border rounded-lg p-4">
        <h2 className="text-xs font-semibold mb-2 text-foreground">Timeline</h2>
        <div className="space-y-1.5">
          {logs?.map((log) => (
            <div key={log.id} className="text-xs flex justify-between border-b border-border pb-1.5">
              <div>
                <span className="font-medium capitalize text-foreground">{log.status.replace(/_/g, " ")}</span>
                {log.note && <span className="text-muted-foreground"> — {log.note}</span>}
              </div>
              <span className="text-muted-foreground">{new Date(log.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}