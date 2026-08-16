import { SupabaseClient } from "@supabase/supabase-js";
import { postPurchaseEntry } from "./accounting.service";

export interface PurchaseLineItem {
  product_id: string;
  quantity: number;
  unit_cost: number;
}

export interface CreatePurchaseInput {
  organizationId: string;
  supplierId?: string;
  items: PurchaseLineItem[];
  discount: number;
  taxPercent: number;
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
    p_tax_percent: input.taxPercent,
    p_payment_method: input.paymentMethod,
    p_amount_paid: input.amountPaid,
  });

  if (error) throw error;

  const { data: invoice } = await supabase
    .from("purchase_invoices")
    .select("*")
    .eq("id", invoiceId)
    .single();

  try {
    await postPurchaseEntry(
      supabase,
      input.organizationId,
      invoiceId,
      Number(invoice!.total),
      Number(invoice!.amount_paid)
    );
  } catch (err: any) {
    console.error("Accounting entry failed for purchase:", err);
    await supabase.from("accounting_failures").insert({
      organization_id: input.organizationId,
      reference_type: "purchase",
      reference_id: invoiceId,
      error_message: err?.message ?? "Unknown accounting error",
    });
  }

  return invoice;
}