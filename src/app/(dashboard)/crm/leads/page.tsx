import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import LeadStatusSelect from "./lead-status-select";

const STATUS_COLORS: Record<string, string> = {
  new: "bg-slate-100 text-slate-700",
  contacted: "bg-blue-100 text-blue-700",
  qualified: "bg-yellow-100 text-yellow-700",
  converted: "bg-green-100 text-green-700",
  lost: "bg-red-100 text-red-700",
};

export default async function LeadsPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: leads } = await supabase
    .from("leads")
    .select("*")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Leads</h1>
          <p className="text-slate-500 text-sm">Track potential customers through your sales pipeline.</p>
        </div>
        <Link href="/crm/leads/add" className="bg-black text-white rounded-lg px-4 py-2 text-sm font-medium text-center">
          + Add Lead
        </Link>
      </div>

      <div className="rounded-2xl border bg-white">
        {!leads || leads.length === 0 ? (
          <p className="text-slate-600 p-8">No leads yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left">
                <tr>
                  <th className="p-4 whitespace-nowrap">Name</th>
                  <th className="p-4 whitespace-nowrap">Phone</th>
                  <th className="p-4 whitespace-nowrap">Source</th>
                  <th className="p-4 whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => (
                  <tr key={lead.id} className="border-t">
                    <td className="p-4 font-medium whitespace-nowrap">{lead.name}</td>
                    <td className="p-4 whitespace-nowrap">{lead.phone ?? "—"}</td>
                    <td className="p-4 whitespace-nowrap">{lead.source ?? "—"}</td>
                    <td className="p-4 whitespace-nowrap">
                      <LeadStatusSelect leadId={lead.id} currentStatus={lead.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}