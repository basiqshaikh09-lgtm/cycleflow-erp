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

  if (!ticket) {
    notFound();
  }

  const { data: parts } = await supabase
    .from("repair_parts")
    .select("*, products(name, sku)")
    .eq("repair_id", id);

  const { data: logs } = await supabase
    .from("repair_status_logs")
    .select("*")
    .eq("repair_id", id)
    .order("created_at", { ascending: false });

  const { data: products } = await supabase
    .from("products")
    .select("id, name, sku, purchase_price, stock")
    .eq("organization_id", org.id)
    .order("name");

  const totalCost = (ticket.actual_cost ?? 0) + (ticket.labor_cost ?? 0);

  const invoiceLink = createElement(
    "a",
    {
      href: `/receipt/repair/${ticket.id}`,
      target: "_blank",
      rel: "noopener noreferrer",
      className: "text-blue-600 text-sm font-medium",
    },
    "View Service Invoice"
  );

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Repair Ticket</h1>
          <p className="text-slate-500">
            {ticket.customers?.name} • {ticket.customers?.phone}
          </p>
        </div>
        {invoiceLink}
      </div>

      <div className="bg-white rounded-2xl border p-6 space-y-3">
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-slate-500 block">Cycle Details</span>
            <span>{ticket.cycle_details ?? "—"}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Mechanic</span>
            <span>{ticket.employees?.name ?? "Unassigned"}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Estimated Cost</span>
            <span>₹{ticket.estimated_cost ?? "—"}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Labor Cost</span>
            <span>₹{ticket.labor_cost}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Parts Cost</span>
            <span>₹{ticket.actual_cost}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Total Cost</span>
            <span className="font-semibold">₹{totalCost}</span>
          </div>
          {ticket.warranty_days > 0 && (
            <div>
              <span className="text-slate-500 block">Warranty</span>
              <span>{ticket.warranty_days} days</span>
            </div>
          )}
        </div>
        <div>
          <span className="text-slate-500 block text-sm">Problem</span>
          <p>{ticket.problem}</p>
        </div>
      </div>

      <RepairActions
        repairId={ticket.id}
        organizationId={org.id}
        currentStatus={ticket.status}
        products={products ?? []}
      />

      <div className="bg-white rounded-2xl border overflow-hidden">
        <h2 className="text-lg font-semibold p-4 border-b">Parts Used</h2>
        {!parts || parts.length === 0 ? (
          <p className="p-6 text-slate-500">No parts recorded yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th className="p-3">Product</th>
                <th className="p-3">Qty</th>
                <th className="p-3">Cost</th>
              </tr>
            </thead>
            <tbody>
              {parts.map((p: any) => (
                <tr key={p.id} className="border-t">
                  <td className="p-3">
                    {p.products?.name}{" "}
                    <span className="text-slate-400">({p.products?.sku})</span>
                  </td>
                  <td className="p-3">{p.quantity}</td>
                  <td className="p-3">₹{p.cost}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="bg-white rounded-2xl border p-4">
        <h2 className="text-lg font-semibold mb-3">Timeline</h2>
        <div className="space-y-2">
          {logs?.map((log) => (
            <div key={log.id} className="text-sm flex justify-between border-b pb-2">
              <div>
                <span className="font-medium capitalize">
                  {log.status.replace(/_/g, " ")}
                </span>
                {log.note && (
                  <span className="text-slate-500"> — {log.note}</span>
                )}
              </div>
              <span className="text-slate-400">
                {new Date(log.created_at).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}