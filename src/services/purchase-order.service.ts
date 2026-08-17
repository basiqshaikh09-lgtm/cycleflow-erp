import { SupabaseClient } from "@supabase/supabase-js";
import { createPurchaseInvoice } from "./purchase.service";

export interface POLineItem {
  product_id: string;
  quantity: number;
  unit_cost: number;
}

export interface CreatePOInput {
  organizationId: string;
  supplierId?: string;
  items: POLineItem[];
  expectedDelivery?: string;
  notes?: string;
}

export async function createPurchaseOrder(
  supabase: SupabaseClient,
  input: CreatePOInput
) {
  const { data: { user } } = await supabase.auth.getUser();

  const { data: poNumber, error: numberError } = await supabase.rpc("next_document_number", {
    p_organization_id: input.organizationId,
    p_counter_type: "purchase_order",
    p_prefix: "PO",
  });
  if (numberError || !poNumber) throw numberError ?? new Error("Failed to generate PO number");

  const { data: po, error } = await supabase
    .from("purchase_orders")
    .insert({
      organization_id: input.organizationId,
      supplier_id: input.supplierId ?? null,
      po_number: poNumber,
      status: "draft",
      expected_delivery: input.expectedDelivery ?? null,
      notes: input.notes,
      created_by: user?.id ?? null,
    })
    .select()
    .single();

  if (error) throw error;

  const itemRows = input.items.map((item) => ({
    purchase_order_id: po.id,
    product_id: item.product_id,
    quantity: item.quantity,
    unit_cost: item.unit_cost,
  }));

  const { error: itemsError } = await supabase.from("purchase_order_items").insert(itemRows);
  if (itemsError) throw itemsError;

  return po;
}

export async function updatePOStatus(
  supabase: SupabaseClient,
  poId: string,
  status: string
) {
  const { error } = await supabase.from("purchase_orders").update({ status }).eq("id", poId);
  if (error) throw error;
}

export async function receivePurchaseOrder(
  supabase: SupabaseClient,
  poId: string,
  paymentMethod: string,
  amountPaid: number
) {
  const { data: po, error: poError } = await supabase.from("purchase_orders").select("*").eq("id", poId).single();
  if (poError || !po) throw poError ?? new Error("Purchase order not found");
  if (po.status === "received") throw new Error("This PO has already been received.");

  const { data: items, error: itemsError } = await supabase
    .from("purchase_order_items")
    .select("product_id, quantity, unit_cost")
    .eq("purchase_order_id", poId);

  if (itemsError || !items) throw itemsError;

  const invoice = await createPurchaseInvoice(supabase, {
    organizationId: po.organization_id,
    supplierId: po.supplier_id ?? undefined,
    items: items.map((i) => ({ product_id: i.product_id, quantity: i.quantity, unit_cost: Number(i.unit_cost) })),
    discount: 0,
    taxPercent: 0,
    paymentMethod,
    amountPaid,
  });

  await supabase.from("purchase_invoices").update({ purchase_order_id: poId }).eq("id", invoice.id);
  await updatePOStatus(supabase, poId, "received");

  return invoice;
}