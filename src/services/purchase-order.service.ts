import { SupabaseClient } from "@supabase/supabase-js";
import { postPurchaseEntry } from "./accounting.service";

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

// Orders no longer add stock. Stock is added only when a supplier bill is confirmed.
export async function receivePurchaseOrder(
  _supabase: SupabaseClient,
  _poId: string,
  _paymentMethod: string,
  _amountPaid: number
): Promise<never> {
  throw new Error("Use \"Add Purchase Bill\" on the order to receive stock.");
}

export interface BillLineInput {
  product_id?: string;
  new_product?: {
    name: string;
    sku: string;
    category: string;
    selling_price: number;
    gst_rate: number;
    barcode?: string;
    brand?: string;
    hsn?: string;
    min_stock?: number;
  };
  quantity: number;
  unit_cost: number;
  gst_rate: number;
}

export interface ConfirmBillInput {
  organizationId: string;
  purchaseOrderId: string;
  supplierInvoiceNumber: string;
  billDate: string;
  items: BillLineInput[];
  discount: number;
  paymentMethod: string;
  amountPaid: number;
  idempotencyKey: string;
}

export async function confirmPurchaseBill(
  supabase: SupabaseClient,
  input: ConfirmBillInput
) {
  const { data, error } = await supabase.rpc("confirm_purchase_bill", {
    p_organization_id: input.organizationId,
    p_purchase_order_id: input.purchaseOrderId,
    p_supplier_invoice_number: input.supplierInvoiceNumber,
    p_bill_date: input.billDate,
    p_items: input.items,
    p_discount: input.discount,
    p_payment_method: input.paymentMethod,
    p_amount_paid: input.amountPaid,
    p_idempotency_key: input.idempotencyKey,
  });

  if (error) throw error;

  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.out_invoice_id) throw new Error("The bill could not be confirmed.");

  const invoiceId = row.out_invoice_id as string;
  const created = Boolean(row.out_created);

  // Only post accounting for a bill created by this call, never for a repeated request.
  if (created) {
    try {
      const { data: invoice } = await supabase
        .from("purchase_invoices")
        .select("total, amount_paid")
        .eq("id", invoiceId)
        .single();
      await postPurchaseEntry(
        supabase,
        input.organizationId,
        invoiceId,
        Number(invoice!.total),
        Number(invoice!.amount_paid)
      );
    } catch (err: any) {
      console.error("Accounting entry failed for purchase bill:", err);
      await supabase.from("accounting_failures").insert({
        organization_id: input.organizationId,
        reference_type: "purchase",
        reference_id: invoiceId,
        error_message: err?.message ?? "Unknown accounting error",
      });
    }
  }

  return { invoiceId, created };
}