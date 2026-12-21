import type { SupabaseClient } from "@supabase/supabase-js";
import type { TallyData } from "./tally-export";

// One database call that returns everything for the period (the database checks the person's role
// and shop, and returns one value, so the 1000-row limit does not apply).
export async function loadTallyData(supabase: SupabaseClient, orgId: string, from: string, to: string): Promise<TallyData> {
  const { data, error } = await supabase.rpc("get_tally_export", { p_organization_id: orgId, p_from: from, p_to: to });
  if (error) throw new Error(error.message);
  const d = (data ?? {}) as Partial<TallyData>;
  return {
    org: d.org ?? { name: "" },
    from,
    to,
    sales: d.sales ?? [],
    returns: d.returns ?? [],
    receipts: d.receipts ?? [],
    writeoffs: d.writeoffs ?? [],
    purchases: d.purchases ?? [],
    payments: d.payments ?? [],
    debitnotes: d.debitnotes ?? [],
    expenses: d.expenses ?? [],
    parties: d.parties ?? [],
  };
}
