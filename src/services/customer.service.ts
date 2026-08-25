import { createClient } from "@/lib/supabase/client";

export interface CustomerInput {
  organization_id: string;
  name: string;
  email?: string;
  phone?: string;
  address?: string;
  state?: string;
  gst?: string;
  credit_limit?: number;
  pricing_tier?: string;
  notes?: string;
}

export async function createCustomer(data: CustomerInput) {
  const supabase = createClient();
  return await supabase.from("customers").insert(data).select().single();
}

export async function deleteCustomer(customerId: string) {
  const supabase = createClient();
  return await supabase.from("customers").delete().eq("id", customerId);
}