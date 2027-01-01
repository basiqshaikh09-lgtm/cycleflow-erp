import { getCurrentOrg } from "@/lib/get-current-org";
import { fetchAll } from "@/lib/fetch-all";
import { isFinancialRole } from "@/lib/report-access";

function scoreBar(score: number) {
  const color = score >= 70 ? "bg-green-500" : score >= 40 ? "bg-yellow-500" : "bg-red-500";
  return (
    <div className="w-full bg-muted rounded-full h-1.5">
      <div className={`h-1.5 rounded-full ${color}`} style={{ width: `${Math.min(100, Math.max(0, score))}%` }} />
    </div>
  );
}

export default async function HealthScorePage() {
  const { supabase, org, role } = await getCurrentOrg();

  if (!isFinancialRole(role)) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">Only owners, admins, managers and accountants can see the Health Score.</p>
      </div>
    );
  }

  const ninetyDaysAgo = new Date();
  ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

  // fetchAll reads page by page, so busy shops are not cut off at 1000 rows
  const [recentInvoices, customers, repairs, expenses] = await Promise.all([
    fetchAll<{ total: number }>((from, to) => supabase.from("sales_invoices").select("id, total").eq("organization_id", org.id).eq("type", "invoice").gte("created_at", ninetyDaysAgo.toISOString()).order("id").range(from, to)),
    fetchAll<{ pending_amount: number | null }>((from, to) => supabase.from("customers").select("id, pending_amount").eq("organization_id", org.id).gt("pending_amount", 0).order("id").range(from, to)),
    fetchAll<{ status: string }>((from, to) => supabase.from("repair_tickets").select("id, status").eq("organization_id", org.id).order("id").range(from, to)),
    fetchAll<{ amount: number }>((from, to) => supabase.from("expenses").select("id, amount").eq("organization_id", org.id).gte("expense_date", ninetyDaysAgo.toISOString().slice(0, 10)).order("id").range(from, to)),
  ]);

  const revenue = (recentInvoices ?? []).reduce((sum, i) => sum + Number(i.total), 0);
  const totalExpenses = (expenses ?? []).reduce((sum, e) => sum + Number(e.amount), 0);
  const totalPending = (customers ?? []).reduce((sum, c) => sum + Number(c.pending_amount ?? 0), 0);

  const completedRepairs = (repairs ?? []).filter((r) => r.status === "delivered").length;
  const totalRepairs = (repairs ?? []).filter((r) => r.status !== "cancelled").length; // a cancelled repair is not an unfinished one
  const repairCompletionRate = totalRepairs > 0 ? (completedRepairs / totalRepairs) * 100 : 100;

  const expenseRatio = revenue > 0 ? (totalExpenses / revenue) * 100 : 0;
  const duesRatio = revenue > 0 ? (totalPending / revenue) * 100 : 0;

  const profitScore = Math.max(0, Math.min(100, 100 - expenseRatio));
  const collectionScore = Math.max(0, Math.min(100, 100 - duesRatio));
  const repairScore = Math.max(0, Math.min(100, repairCompletionRate));
  const activityScore = revenue > 0 ? 100 : 20;
  // a shop without repairs is not judged on repairs
  const scores = [profitScore, collectionScore, activityScore, ...(totalRepairs > 0 ? [repairScore] : [])];
  const overallScore = Math.round(scores.reduce((x, y) => x + y, 0) / scores.length);

  const factors = [
    { label: "Profitability", score: Math.round(profitScore) },
    { label: "Collection Health", score: Math.round(collectionScore) },
    ...(totalRepairs > 0 ? [{ label: "Repair Completion Rate", score: Math.round(repairScore) }] : []),
    { label: "Sales Activity", score: Math.round(activityScore) },
  ];

  const suggestions: string[] = [];
  if (expenseRatio > 60) suggestions.push("Expenses are consuming a large share of revenue — review recurring costs.");
  if (duesRatio > 30) suggestions.push("A significant portion of revenue is tied up in customer dues — follow up on pending payments.");
  if (repairCompletionRate < 60 && totalRepairs > 1) suggestions.push("Several repairs remain incomplete — check for bottlenecks in the workshop.");
  if (revenue === 0) suggestions.push("No sales recorded in the last 90 days.");
  if (suggestions.length === 0) suggestions.push("Your business metrics look healthy across the board.");

  return (
    <div className="max-w-xl space-y-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">Business Health Score</h1>
        <p className="text-muted-foreground text-xs">Based on the last 90 days of activity</p>
      </div>

      <div className="bg-card border border-border rounded-lg p-6 text-center">
        <p className="text-4xl font-bold text-foreground">{overallScore}</p>
        <p className="text-muted-foreground text-xs mt-1">out of 100</p>
      </div>

      <div className="bg-card border border-border rounded-lg p-4 space-y-3">
        {factors.map((f) => (
          <div key={f.label}>
            <div className="flex justify-between text-xs mb-1"><span className="text-foreground">{f.label}</span><span className="text-muted-foreground">{f.score}/100</span></div>
            {scoreBar(f.score)}
          </div>
        ))}
      </div>

      <div className="bg-card border border-border rounded-lg p-4">
        <h2 className="font-semibold mb-2 text-xs text-foreground">Suggestions</h2>
        <ul className="space-y-1.5 text-xs text-muted-foreground list-disc list-inside">
          {suggestions.map((s, i) => <li key={i}>{s}</li>)}
        </ul>
      </div>
    </div>
  );
}