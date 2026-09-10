import { createClient } from "@/lib/supabase/client";

export interface SupplierInput {
  organization_id: string;
  name: string;
  contact_person?: string;
  email?: string;
  phone?: string;
  gst?: string;
  pan?: string;
  address?: string;
  bank_account_name?: string;
  bank_account_number?: string;
  bank_ifsc?: string;
  state?: string;
}

export async function createSupplier(data: SupplierInput) {
  const supabase = createClient();
  return await supabase.from("suppliers").insert(data).select().single();
}

export async function deleteSupplier(supplierId: string) {
  const supabase = createClient();
  return await supabase.from("suppliers").delete().eq("id", supplierId);
}