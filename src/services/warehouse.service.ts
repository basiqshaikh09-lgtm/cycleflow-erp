import { SupabaseClient } from "@supabase/supabase-js";

export async function getOrCreateDefaultWarehouse(
  supabase: SupabaseClient,
  organizationId: string
) {
  const { data: existing } = await supabase
    .from("warehouses")
    .select("*")
    .eq("organization_id", organizationId)
    .eq("is_default", true)
    .maybeSingle();

  if (existing) return existing;

  const { data: created, error } = await supabase
    .from("warehouses")
    .insert({
      organization_id: organizationId,
      name: "Main Warehouse",
      is_default: true,
    })
    .select()
    .single();

  if (error) throw error;
  return created;
}