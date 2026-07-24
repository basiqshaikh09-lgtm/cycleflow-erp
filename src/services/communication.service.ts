import { SupabaseClient } from "@supabase/supabase-js";

export interface CommunicationInput {
  organizationId: string;
  customerId: string;
  type: string;
  message: string;
}

export async function addCommunication(
  supabase: SupabaseClient,
  input: CommunicationInput
) {
  const { data: { user } } = await supabase.auth.getUser();

  const { error } = await supabase.from("customer_communications").insert({
    organization_id: input.organizationId,
    customer_id: input.customerId,
    type: input.type,
    message: input.message,
    created_by: user?.id ?? null,
  });

  if (error) throw error;
}