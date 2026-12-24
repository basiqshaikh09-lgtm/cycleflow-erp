import { getCurrentOrg } from "@/lib/get-current-org";
import Link from "next/link";
import { canAccess } from "@/lib/permissions";
import ChangesList from "./changes-list";

const SALE_TYPE: Record<string, string> = { invoice: "Sale", quotation: "Quotation", sales_order: "Sales order", opening: "Opening balance" };

export default async function ActivityLogPage({ searchParams }: { searchParams: Promise<{ tab?: string; page?: string; what?: string }> }) {
  const { supabase, org, role } = await getCurrentOrg();
  if (!canAccess(role, "Activity Log")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don't have access to the Activity Log.</p></div>;
  }

  const params = await searchParams;
  const entriesTab = params.tab === "entries";
  const tab = (on: boolean) => `border rounded-md px-3 py-1.5 text-xs font-medium ${on ? "bg-brand text-brand-foreground border-brand" : "border-border text-foreground"}`;
  const header = (
    <div className="space-y-2">
      <div>
        <h1 className="text-xl font-bold text-foreground">Activity Log</h1>
        <p className="text-muted-foreground text-xs">{entriesTab ? "The latest bills, purchases, expenses and repairs, and who made them." : "Who changed what, and when. Nobody can edit or delete this list."}</p>
      </div>
      <div className="flex gap-1.5">
        <Link prefetch={false} href="/activity-log" className={tab(!entriesTab)}>Changes</Link>
        <Link prefetch={false} href="/activity-log?tab=entries" className={tab(entriesTab)}>New entries</Link>
      </div>
    </div>
  );
  if (!entriesTab) {
    return (
      <div className="space-y-3">
        {header}
        <ChangesList supabase={supabase} orgId={org.id} page={Math.max(1, Math.floor(Number(params.page)) || 1)} what={params.what ?? ""} />
      </div>
    );
  }

  const { data: members } = await supabase.from("org_members").select("user_id, full_name, email").eq("organization_id", org.id);
  const nameByUserId: Record<string, string> = {};
  for (const m of members ?? []) nameByUserId[m.user_id] = m.full_name ?? m.email ?? "Unknown";

  const [{ data: sales }, { data: purchases }, { data: expenses }, { data: repairs }] = await Promise.all([
    supabase.from("sales_invoices").select("id, type, invoice_number, total, created_at, created_by").eq("organization_id", org.id).order("created_at", { ascending: false }).limit(20),
    supabase.from("purchase_invoices").select("id, invoice_number, total, created_at, created_by").eq("organization_id", org.id).order("created_at", { ascending: false }).limit(20),
    supabase.from("expenses").select("id, amount, description, created_at, created_by").eq("organization_id", org.id).order("created_at", { ascending: false }).limit(20),
    supabase.from("repair_tickets").select("id, problem, created_at, created_by").eq("organization_id", org.id).order("created_at", { ascending: false }).limit(20),
  ]);

  type Entry = { type: string; description: string; user: string; date: string };
  const entries: Entry[] = [
    ...(sales ?? []).map((s) => ({ type: SALE_TYPE[s.type] ?? "Sale", description: `${s.invoice_number} — ₹${s.total}`, user: s.created_by ? nameByUserId[s.created_by] ?? "Unknown" : "—", date: s.created_at })),
    ...(purchases ?? []).map((p) => ({ type: "Purchase", description: `${p.invoice_number} — ₹${p.total}`, user: p.created_by ? nameByUserId[p.created_by] ?? "Unknown" : "—", date: p.created_at })),
    ...(expenses ?? []).map((e) => ({ type: "Expense", description: `${e.description ?? "Expense"} — ₹${e.amount}`, user: e.created_by ? nameByUserId[e.created_by] ?? "Unknown" : "—", date: e.created_at })),
    ...(repairs ?? []).map((r) => ({ type: "Repair", description: r.problem, user: r.created_by ? nameByUserId[r.created_by] ?? "Unknown" : "—", date: r.created_at })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <div className="space-y-3">
      {header}

      <div className="rounded-lg border border-border bg-card">
        {entries.length === 0 ? (
          <p className="text-muted-foreground p-6 text-xs">No activity recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="px-3 py-2 text-foreground font-medium">Type</th>
                  <th className="px-3 py-2 text-foreground font-medium">Description</th>
                  <th className="px-3 py-2 text-foreground font-medium">By</th>
                  <th className="px-3 py-2 text-foreground font-medium">When</th>
                </tr>
              </thead>
              <tbody>
                {entries.slice(0, 50).map((e, i) => (
                  <tr key={i} className="border-t border-border hover:bg-muted/50">
                    <td className="px-3 py-1.5 font-medium text-foreground">{e.type}</td>
                    <td className="px-3 py-1.5 text-muted-foreground">{e.description}</td>
                    <td className="px-3 py-1.5 text-muted-foreground">{e.user}</td>
                    <td className="px-3 py-1.5 text-muted-foreground">{new Date(e.date).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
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