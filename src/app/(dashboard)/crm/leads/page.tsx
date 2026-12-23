import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import LeadStatusSelect from "./lead-status-select";

export default async function LeadsPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: leads } = await supabase.from("leads").select("*").eq("organization_id", org.id).order("created_at", { ascending: false });

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-foreground">Leads</h1>
          <p className="text-muted-foreground text-xs">Track potential customers through your sales pipeline</p>
        </div>
        <Link prefetch={false} href="/crm/leads/add" className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium text-center">
          + Add Lead
        </Link>
      </div>

      <div className="rounded-lg border border-border bg-card">
        {!leads || leads.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">No leads yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="px-3 py-2 text-foreground font-medium">Name</th>
                  <th className="px-3 py-2 text-foreground font-medium">Phone</th>
                  <th className="px-3 py-2 text-foreground font-medium">Source</th>
                  <th className="px-3 py-2 text-foreground font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => (
                  <tr key={lead.id} className="border-t border-border">
                    <td className="px-3 py-1.5 font-medium text-foreground">{lead.name}</td>
                    <td className="px-3 py-1.5 text-muted-foreground">{lead.phone ?? "—"}</td>
                    <td className="px-3 py-1.5 text-muted-foreground">{lead.source ?? "—"}</td>
                    <td className="px-3 py-1.5"><LeadStatusSelect leadId={lead.id} currentStatus={lead.status} /></td>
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