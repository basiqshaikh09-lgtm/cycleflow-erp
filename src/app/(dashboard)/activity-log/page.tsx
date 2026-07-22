import { getCurrentOrg } from "@/lib/get-current-org";

export default async function ActivityLogPage() {
  const { supabase, org } = await getCurrentOrg();

  const { data: members } = await supabase
    .from("org_members")
    .select("user_id, full_name, email")
    .eq("organization_id", org.id);

  const nameByUserId: Record<string, string> = {};
  for (const m of members ?? []) {
    nameByUserId[m.user_id] = m.full_name ?? m.email ?? "Unknown";
  }

  const [
    { data: sales },
    { data: purchases },
    { data: expenses },
    { data: repairs },
  ] = await Promise.all([
    supabase.from("sales_invoices").select("id, invoice_number, total, created_at, created_by").eq("organization_id", org.id).order("created_at", { ascending: false }).limit(20),
    supabase.from("purchase_invoices").select("id, invoice_number, total, created_at, created_by").eq("organization_id", org.id).order("created_at", { ascending: false }).limit(20),
    supabase.from("expenses").select("id, amount, description, created_at, created_by").eq("organization_id", org.id).order("created_at", { ascending: false }).limit(20),
    supabase.from("repair_tickets").select("id, problem, created_at, created_by").eq("organization_id", org.id).order("created_at", { ascending: false }).limit(20),
  ]);

  type Entry = { type: string; description: string; user: string; date: string };

  const entries: Entry[] = [
    ...(sales ?? []).map((s) => ({
      type: "Sale",
      description: `${s.invoice_number} — ₹${s.total}`,
      user: s.created_by ? (nameByUserId[s.created_by] ?? "Unknown") : "—",
      date: s.created_at,
    })),
    ...(purchases ?? []).map((p) => ({
      type: "Purchase",
      description: `${p.invoice_number} — ₹${p.total}`,
      user: p.created_by ? (nameByUserId[p.created_by] ?? "Unknown") : "—",
      date: p.created_at,
    })),
    ...(expenses ?? []).map((e) => ({
      type: "Expense",
      description: `${e.description ?? "Expense"} — ₹${e.amount}`,
      user: e.created_by ? (nameByUserId[e.created_by] ?? "Unknown") : "—",
      date: e.created_at,
    })),
    ...(repairs ?? []).map((r) => ({
      type: "Repair",
      description: r.problem,
      user: r.created_by ? (nameByUserId[r.created_by] ?? "Unknown") : "—",
      date: r.created_at,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">Activity Log</h1>
        <p className="text-slate-500 text-sm">
          Recent actions across sales, purchases, expenses, and repairs.
        </p>
      </div>

      <div className="rounded-2xl border bg-white">
        {entries.length === 0 ? (
          <p className="text-slate-600 p-8">No activity recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left">
                <tr>
                  <th className="p-4 whitespace-nowrap">Type</th>
                  <th className="p-4 whitespace-nowrap">Description</th>
                  <th className="p-4 whitespace-nowrap">By</th>
                  <th className="p-4 whitespace-nowrap">When</th>
                </tr>
              </thead>
              <tbody>
                {entries.slice(0, 50).map((e, i) => (
                  <tr key={i} className="border-t">
                    <td className="p-4 whitespace-nowrap font-medium">{e.type}</td>
                    <td className="p-4 whitespace-nowrap">{e.description}</td>
                    <td className="p-4 whitespace-nowrap">{e.user}</td>
                    <td className="p-4 whitespace-nowrap">{new Date(e.date).toLocaleString()}</td>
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