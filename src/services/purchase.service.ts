import { SupabaseClient } from "@supabase/supabase-js";

export interface PurchaseLineItem {
  product_id: string;
  quantity: number;
  unit_cost: number;
  gst_rate?: number;
}

export interface CreatePurchaseInput {
  organizationId: string;
  supplierId?: string;
  items: PurchaseLineItem[];
  discount: number;
  paymentMethod: string;
  amountPaid: number;
  notes?: string;
}

export async function createPurchaseInvoice(
  supabase: SupabaseClient,
  input: CreatePurchaseInput
) {
  const { data: invoiceId, error } = await supabase.rpc("complete_purchase", {
    p_organization_id: input.organizationId,
    p_supplier_id: input.supplierId ?? null,
    p_items: input.items,
    p_discount: input.discount,
    p_payment_method: input.paymentMethod,
    p_amount_paid: input.amountPaid,
  });

  if (error) throw error;

  const { data: invoice } = await supabase
    .from("purchase_invoices")
    .select("*")
    .eq("id", invoiceId)
    .single();

  // stock, dues and the accounting entry were saved by complete_purchase in the same step
  return invoice;
}