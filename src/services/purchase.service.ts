import { SupabaseClient } from "@supabase/supabase-js";
import { recordStockMovement } from "./stock-ledger.service";
import { getOrCreateDefaultWarehouse } from "./warehouse.service";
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
  const subtotal = input.items.reduce(
    (sum, item) => sum + item.quantity * item.unit_cost,
    0
  );
  const afterDiscount = subtotal - input.discount;
  const tax = (afterDiscount * input.taxPercent) / 100;
  const total = afterDiscount + tax;
  const amountDue = total - input.amountPaid;

  const invoiceNumber = `PUR-${Date.now()}`;

  const { data: invoice, error: invoiceError } = await supabase
    .from("purchase_invoices")
    .insert({
      organization_id: input.organizationId,
      invoice_number: invoiceNumber,
      supplier_id: input.supplierId ?? null,
      subtotal,
      discount: input.discount,
      tax,
      total,
      amount_paid: input.amountPaid,
      amount_due: amountDue,
      payment_method: input.paymentMethod,
      notes: input.notes,
    })
    .select()
    .single();

  if (invoiceError) throw invoiceError;

  const itemRows = input.items.map((item) => ({
    purchase_invoice_id: invoice.id,
    product_id: item.product_id,
    quantity: item.quantity,
    unit_cost: item.unit_cost,
    total: item.quantity * item.unit_cost,
  }));

  const { error: itemsError } = await supabase
    .from("purchase_invoice_items")
    .insert(itemRows);

  if (itemsError) throw itemsError;

  const warehouse = await getOrCreateDefaultWarehouse(
    supabase,
    input.organizationId
  );

  for (const item of input.items) {
    await recordStockMovement(supabase, {
      organizationId: input.organizationId,
      productId: item.product_id,
      warehouseId: warehouse.id,
      type: "purchase",
      quantity: Math.abs(item.quantity),
      referenceType: "purchase_invoice",
      referenceId: invoice.id,
    });
  }

  if (input.supplierId && amountDue > 0) {
    const { data: supplier } = await supabase
      .from("suppliers")
      .select("outstanding_amount")
      .eq("id", input.supplierId)
      .single();

    if (supplier) {
      await supabase
        .from("suppliers")
        .update({
          outstanding_amount: (supplier.outstanding_amount ?? 0) + amountDue,
        })
        .eq("id", input.supplierId);
    }
  }

  try {
    await postPurchaseEntry(
      supabase,
      input.organizationId,
      invoice.id,
      total,
      input.amountPaid
    );
  } catch (err) {
    console.error("Accounting entry failed for purchase:", err);
  }

  return invoice;
}