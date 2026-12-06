import { notFound } from "next/navigation";
import { createElement } from "react";
import { getCurrentOrg } from "@/lib/get-current-org";
import RepairActions from "./repair-actions";

export default async function RepairDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, org } = await getCurrentOrg();

  const { data: ticket } = await supabase
    .from("repair_tickets")
    .select("*, customers(name, phone), employees(name)")
    .eq("id", id)
    .eq("organization_id", org.id)
    .single();

  if (!ticket) notFound();

  const { data: parts } = await supabase.from("repair_parts").select("*, products(name, sku)").eq("repair_id", id);
  const { data: logs } = await supabase.from("repair_status_logs").select("*").eq("repair_id", id).order("created_at", { ascending: false });
  const { data: products } = await supabase.from("products").select("id, name, sku, purchase_price, stock").eq("organization_id", org.id).order("name");

  const subtotal = (ticket.actual_cost ?? 0) + (ticket.labor_cost ?? 0);
  const totalCost = subtotal + Number(ticket.tax_amount ?? 0);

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
          <div><span className="text-muted-foreground block">Estimated Cost</span><span className="text-foreground">₹{ticket.estimated_cost ?? "—"}</span></div>
          <div><span className="text-muted-foreground block">Labor Cost</span><span className="text-foreground">₹{ticket.labor_cost}</span></div>
          <div><span className="text-muted-foreground block">Parts Cost</span><span className="text-foreground">₹{ticket.actual_cost}</span></div>
          <div><span className="text-muted-foreground block">GST ({ticket.tax_percent ?? 18}%)</span><span className="text-foreground">₹{Number(ticket.tax_amount ?? 0).toFixed(0)}</span></div>
          <div><span className="text-muted-foreground block">Total Cost</span><span className="font-semibold text-foreground">₹{totalCost.toFixed(0)}</span></div>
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
        products={products ?? []}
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
                <th className="px-3 py-2 text-foreground font-medium">Cost</th>
              </tr>
            </thead>
            <tbody>
              {parts.map((p: any) => (
                <tr key={p.id} className="border-t border-border">
                  <td className="px-3 py-1.5 text-foreground">{p.products?.name} <span className="text-muted-foreground">({p.products?.sku})</span></td>
                  <td className="px-3 py-1.5 text-foreground">{p.quantity}</td>
                  <td className="px-3 py-1.5 text-foreground">₹{p.cost}</td>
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