import { SupabaseClient } from "@supabase/supabase-js";

// One database step: debit note, stock out, supplier balance and accounting
// all succeed together or none of them happen (create_debit_note in the database).
export async function createDebitNote(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    purchaseInvoiceId: string;
    reason?: string;
    items: { product_id: string; quantity: number }[];
    idempotencyKey: string;
  }
): Promise<string> {
  const { data, error } = await supabase.rpc("create_debit_note", {
    p_organization_id: input.organizationId,
    p_purchase_invoice_id: input.purchaseInvoiceId,
    p_items: input.items.map((i) => ({ product_id: i.product_id, quantity: i.quantity })),
    p_reason: input.reason ?? null,
    p_idempotency_key: input.idempotencyKey,
  });
  if (error) throw error;
  return data as string;
}
