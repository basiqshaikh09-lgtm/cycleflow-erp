import { SupabaseClient } from "@supabase/supabase-js";

export interface ReturnLineItem {
  product_id: string;
  quantity: number;
  unit_price?: number; // ignored: the refund is worked out from what the customer actually paid
}

// One database step: credit note, stock back in, refund, customer balance and accounting
// all succeed together or none of them happen.
export async function createCreditNote(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    salesInvoiceId: string;
    customerId?: string;
    reason?: string;
    items: ReturnLineItem[];
    idempotencyKey?: string;
  }
) {
  const { data: creditNoteId, error } = await supabase.rpc("create_credit_note", {
    p_organization_id: input.organizationId,
    p_sales_invoice_id: input.salesInvoiceId,
    p_items: input.items.map((i) => ({ product_id: i.product_id, quantity: i.quantity })),
    p_reason: input.reason ?? null,
    p_idempotency_key: input.idempotencyKey ?? crypto.randomUUID(),
  });

  if (error) throw error;

  const { data: creditNote } = await supabase
    .from("credit_notes")
    .select("*")
    .eq("id", creditNoteId)
    .single();

  return creditNote;
}