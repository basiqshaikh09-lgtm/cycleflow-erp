import { getCurrentOrg } from "@/lib/get-current-org";
import RecalculateButton from "./recalculate-button";
import { fetchAll } from "@/lib/fetch-all";

const TIER_COLORS: Record<string, string> = {
  silver: "bg-slate-200 text-slate-700",
  gold: "bg-yellow-100 text-yellow-700",
  platinum: "bg-blue-100 text-blue-700",
  diamond: "bg-purple-100 text-purple-700",
};

export default async function LoyaltyPage() {
  const { supabase, org } = await getCurrentOrg();

  const customers = await fetchAll<any>((from, to) =>
    supabase
      .from("customers")
      .select("id, name, phone, loyalty_points, membership_tier, pending_amount")
      .eq("organization_id", org.id)
      .order("loyalty_points", { ascending: false })
      .order("id")
      .range(from, to)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground">Loyalty & Membership</h1>
          <p className="text-muted-foreground text-sm">
            Tiers: Silver (default) → Gold (₹50k+ lifetime) → Platinum (₹1L+) → Diamond (₹2L+)
          </p>
        </div>
        <RecalculateButton orgId={org.id} />
      </div>

      <div className="rounded-2xl border border-border bg-card">
        {!customers || customers.length === 0 ? (
          <p className="text-muted-foreground p-8">No customers yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted text-left">
                <tr>
                  <th className="p-4 whitespace-nowrap text-foreground">Customer</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Tier</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Loyalty Points</th>
                  <th className="p-4 whitespace-nowrap text-foreground">Pending</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id} className="border-t border-border">
                    <td className="p-4 font-medium whitespace-nowrap text-foreground">{c.name}</td>
                    <td className="p-4 whitespace-nowrap">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium capitalize ${TIER_COLORS[c.membership_tier] ?? ""}`}>
                        {c.membership_tier}
                      </span>
                    </td>
                    <td className="p-4 whitespace-nowrap text-foreground">{c.loyalty_points}</td>
                    <td className="p-4 whitespace-nowrap text-foreground">₹{c.pending_amount}</td>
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