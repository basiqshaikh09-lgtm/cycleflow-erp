import { createClient } from "@/lib/supabase/client";

export interface CreateOrganizationData {
  name: string;
  owner_name: string;
  email: string;
  phone: string;
  gst_number?: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  currency: string;
  timezone: string;
  owner_id: string;
}

export async function createOrganization(
  data: CreateOrganizationData
) {
  const supabase = createClient();

  return await supabase
    .from("organizations")
    .insert(data)
    .select()
    .single();
}