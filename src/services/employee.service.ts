import { createClient } from "@/lib/supabase/client";

export interface EmployeeInput {
  organization_id: string;
  name: string;
  department?: string;
  designation?: string;
}

export async function createEmployee(data: EmployeeInput) {
  const supabase = createClient();
  return await supabase.from("employees").insert(data).select().single();
}