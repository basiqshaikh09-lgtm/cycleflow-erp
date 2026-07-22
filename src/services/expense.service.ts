import { createClient } from "@/lib/supabase/client";

export interface ExpenseInput {
  organization_id: string;
  category_id?: string;
  amount: number;
  description?: string;
  expense_date: string;
  payment_method?: string;
  created_by?: string;
}

export async function createExpense(data: ExpenseInput) {
  const supabase = createClient();
  return await supabase.from("expenses").insert(data).select().single();
}

export async function getOrCreateCategory(organizationId: string, name: string) {
  const supabase = createClient();

  const { data: existing } = await supabase
    .from("expense_categories")
    .select("*")
    .eq("organization_id", organizationId)
    .eq("name", name)
    .maybeSingle();

  if (existing) return existing;

  const { data: created, error } = await supabase
    .from("expense_categories")
    .insert({ organization_id: organizationId, name })
    .select()
    .single();

  if (error) throw error;
  return created;
}