import { getCurrentOrg } from "@/lib/get-current-org";

function scoreBar(score: number) {
  const color = score >= 70 ? "bg-green-500" : score >= 40 ? "bg-yellow-500" : "bg-red-500";
  return (
    <div className="w-full bg-muted rounded-full h-2">
      <div className={`h-2 rounded-full ${color}`} style={{ width: `${Math.min(100, Math.max(0, score))}%` }} />
    </div>
  );
}

export default async function HealthScorePage() {
  const { supabase, org } = await getCurrentOrg();

  const ninetyDaysAgo = new Date();
  ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

  const [
    { data: recentInvoices },
    { data: products },
    { data: customers },
    { data: repairs },
    { data: expenses },
  ] = await Promise.all([
    supabase.from("sales_invoices").select("total, created_at").eq("organization_id", org.id).eq("type", "invoice").gte("created_at", ninetyDaysAgo.toISOString()),
    supabase.from("products").select("stock, purchase_price").eq("organization_id", org.id),
    supabase.from("customers").select("pending_amount").eq("organization_id", org.id),
    supabase.from("repair_tickets").select("status").eq("organization_id", org.id),
    supabase.from("expenses").select("amount").eq("organization_id", org.id).gte("expense_date", ninetyDaysAgo.toISOString().slice(0, 10)),
  ]);

  const revenue = (recentInvoices ?? []).reduce((sum, i) => sum + Number(i.total), 0);
  const totalExpenses = (expenses ?? []).reduce((sum, e) => sum + Number(e.amount), 0);
  const inventoryValue = (products ?? []).reduce((sum, p) => sum + p.stock * Number(p.purchase_price), 0);
  const totalPending = (customers ?? []).reduce((sum, c) => sum + Number(c.pending_amount ?? 0), 0);

  const completedRepairs = (repairs ?? []).filter((r) => r.status === "delivered").length;
  const totalRepairs = (repairs ?? []).length || 1;
  const repairCompletionRate = (completedRepairs / totalRepairs) * 100;

  const expenseRatio = revenue > 0 ? (totalExpenses / revenue) * 100 : 0;
  const duesRatio = revenue > 0 ? (totalPending / revenue) * 100 : 0;

  const profitScore = Math.max(0, Math.min(100, 100 - expenseRatio));
  const collectionScore = Math.max(0, Math.min(100, 100 - duesRatio));
  const repairScore = Math.max(0, Math.min(100, repairCompletionRate));
  const activityScore = revenue > 0 ? 100 : 20;

  const overallScore = Math.round((profitScore + collectionScore + repairScore + activityScore) / 4);

  const factors = [
    { label: "Profitability (expenses vs revenue)", score: Math.round(profitScore) },
    { label: "Collection Health (dues vs revenue)", score: Math.round(collectionScore) },
    { label: "Repair Completion Rate", score: Math.round(repairScore) },
    { label: "Sales Activity", score: Math.round(activityScore) },
  ];

  const suggestions: string[] = [];
  if (expenseRatio > 60) suggestions.push("Expenses are consuming a large share of revenue — review recurring costs.");
  if (duesRatio > 30) suggestions.push("A significant portion of revenue is tied up in customer dues — follow up on pending payments.");
  if (repairCompletionRate < 60 && totalRepairs > 1) suggestions.push("Several repairs remain incomplete — check for bottlenecks in the workshop.");
  if (revenue === 0) suggestions.push("No sales recorded in the last 90 days.");
  if (suggestions.length === 0) suggestions.push("Your business metrics look healthy across the board.");

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-foreground">Business Health Score</h1>
        <p className="text-muted-foreground text-sm">Based on the last 90 days of activity.</p>
      </div>

      <div className="bg-card border border-border rounded-2xl p-8 text-center">
        <p className="text-6xl font-bold text-foreground">{overallScore}</p>
        <p className="text-muted-foreground mt-2">out of 100</p>
      </div>

      <div className="bg-card border border-border rounded-2xl p-6 space-y-4">
        {factors.map((f) => (
          <div key={f.label}>
            <div className="flex justify-between text-sm mb-1">
              <span className="text-foreground">{f.label}</span>
              <span className="text-muted-foreground">{f.score}/100</span>
            </div>
            {scoreBar(f.score)}
          </div>
        ))}
      </div>

      <div className="bg-card border border-border rounded-2xl p-6">
        <h2 className="font-semibold mb-3 text-foreground">Suggestions</h2>
        <ul className="space-y-2 text-sm text-muted-foreground list-disc list-inside">
          {suggestions.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      </div>

      <p className="text-xs text-slate-400">
        This score is a simple weighted calculation from your own data — not a certified financial rating.
      </p>
    </div>
  );
}