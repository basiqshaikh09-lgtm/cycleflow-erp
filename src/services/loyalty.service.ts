import { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "@/lib/fetch-all";

export function tierForSpend(spend: number): string {
  if (spend >= 200000) return "diamond";
  if (spend >= 100000) return "platinum";
  if (spend >= 50000) return "gold";
  return "silver";
}

export async function recalculateCustomerTiers(
  supabase: SupabaseClient,
  organizationId: string
) {
  // read everything once (also past 1000 rows), then change only the customers whose tier is different
  const [customers, invoices] = await Promise.all([
    fetchAll<{ id: string; membership_tier: string | null }>((from, to) => supabase.from("customers").select("id, membership_tier").eq("organization_id", organizationId).order("id").range(from, to)),
    fetchAll<{ id: string; customer_id: string; total: number }>((from, to) => supabase.from("sales_invoices").select("id, customer_id, total").eq("organization_id", organizationId).eq("type", "invoice").not("customer_id", "is", null).order("id").range(from, to)),
  ]);

  const spend = new Map<string, number>();
  for (const i of invoices) spend.set(i.customer_id, (spend.get(i.customer_id) ?? 0) + Number(i.total));

  const move = new Map<string, string[]>();
  for (const c of customers) {
    const tier = tierForSpend(spend.get(c.id) ?? 0);
    if (tier !== c.membership_tier) move.set(tier, [...(move.get(tier) ?? []), c.id]);
  }
  for (const [tier, ids] of move) {
    for (let at = 0; at < ids.length; at += 100) {
      const { error } = await supabase.from("customers").update({ membership_tier: tier }).in("id", ids.slice(at, at + 100));
      if (error) throw error;
    }
  }
}
