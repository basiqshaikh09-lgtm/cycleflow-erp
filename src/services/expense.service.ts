import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

export interface ExpenseInput {
  organizationId: string;
  category: string;
  amount: number;
  expenseDate: string; // YYYY-MM-DD
  paymentMethod?: string;
  description?: string;
  idempotencyKey: string;
}

// One database step (create_expense): the expense and its accounting entry
// (Expenses Dr, Cash Cr) are saved together, or neither is. Saving twice with the
// same idempotencyKey saves once.
export async function createExpense(supabase: SupabaseClient, input: ExpenseInput): Promise<string> {
  const { data, error } = await supabase.rpc("create_expense", {
    p_organization_id: input.organizationId,
    p_category: input.category,
    p_amount: input.amount,
    p_expense_date: input.expenseDate,
    p_payment_method: input.paymentMethod ?? "cash",
    p_description: input.description ?? null,
    p_idempotency_key: input.idempotencyKey,
  });
  if (error) throw error;
  return data as string;
}

// Kept for any screen that lists or picks categories.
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
