import { SupabaseClient } from "@supabase/supabase-js";

export interface LeadInput {
  organizationId: string;
  name: string;
  phone?: string;
  email?: string;
  source?: string;
  notes?: string;
}

export async function createLead(supabase: SupabaseClient, input: LeadInput) {
  const { data: { user } } = await supabase.auth.getUser();

  const { data, error } = await supabase
    .from("leads")
    .insert({
      organization_id: input.organizationId,
      name: input.name,
      phone: input.phone,
      email: input.email,
      source: input.source,
      notes: input.notes,
      created_by: user?.id ?? null,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateLeadStatus(
  supabase: SupabaseClient,
  leadId: string,
  status: string
) {
  const { error } = await supabase.from("leads").update({ status }).eq("id", leadId);
  if (error) throw error;
}

export async function deleteLead(supabase: SupabaseClient, leadId: string) {
  const { error } = await supabase.from("leads").delete().eq("id", leadId);
  if (error) throw error;
}