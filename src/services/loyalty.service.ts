import { SupabaseClient } from "@supabase/supabase-js";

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
  const { data: customers } = await supabase
    .from("customers")
    .select("id")
    .eq("organization_id", organizationId);

  if (!customers) return;

  for (const c of customers) {
    const { data: invoices } = await supabase
      .from("sales_invoices")
      .select("total")
      .eq("customer_id", c.id)
      .eq("type", "invoice");

    const spend = (invoices ?? []).reduce((sum, i) => sum + Number(i.total), 0);
    const tier = tierForSpend(spend);

    await supabase.from("customers").update({ membership_tier: tier }).eq("id", c.id);
  }
}