import { SupabaseClient } from "@supabase/supabase-js";
import { recordStockMovement } from "./stock-ledger.service";
import { getOrCreateDefaultWarehouse } from "./warehouse.service";
import { postSaleEntry } from "./accounting.service";

export interface SaleLineItem {
  product_id: string;
  quantity: number;
  unit_price: number;
}

export interface CreateSaleInput {
  organizationId: string;
  customerId?: string;
  items: SaleLineItem[];
  discount: number;
  taxPercent: number;
  paymentMethod: string;
  amountPaid: number;
  notes?: string;
}

export async function createSalesInvoice(
  supabase: SupabaseClient,
  input: CreateSaleInput
) {
  const subtotal = input.items.reduce(
    (sum, item) => sum + item.quantity * item.unit_price,
    0
  );
  const afterDiscount = subtotal - input.discount;
  const tax = (afterDiscount * input.taxPercent) / 100;
  const total = afterDiscount + tax;
  const amountDue = total - input.amountPaid;

  const invoiceNumber = `INV-${Date.now()}`;

  const { data: invoice, error: invoiceError } = await supabase
    .from("sales_invoices")
    .insert({
      organization_id: input.organizationId,
      invoice_number: invoiceNumber,
      customer_id: input.customerId ?? null,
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
    invoice_id: invoice.id,
    product_id: item.product_id,
    quantity: item.quantity,
    unit_price: item.unit_price,
    total: item.quantity * item.unit_price,
  }));

  const { error: itemsError } = await supabase
    .from("sales_invoice_items")
    .insert(itemRows);

  if (itemsError) throw itemsError;

  const warehouse = await getOrCreateDefaultWarehouse(
    supabase,
    input.organizationId
  );

  let costOfGoods = 0;

  for (const item of input.items) {
    await recordStockMovement(supabase, {
      organizationId: input.organizationId,
      productId: item.product_id,
      warehouseId: warehouse.id,
      type: "sale",
      quantity: -Math.abs(item.quantity),
      referenceType: "sales_invoice",
      referenceId: invoice.id,
    });

    const { data: product } = await supabase
      .from("products")
      .select("purchase_price")
      .eq("id", item.product_id)
      .single();

    if (product) {
      costOfGoods += item.quantity * Number(product.purchase_price);
    }
  }

  if (input.customerId && amountDue > 0) {
    const { data: customer } = await supabase
      .from("customers")
      .select("pending_amount")
      .eq("id", input.customerId)
      .single();

    if (customer) {
      await supabase
        .from("customers")
        .update({
          pending_amount: (customer.pending_amount ?? 0) + amountDue,
        })
        .eq("id", input.customerId);
    }
  }

  // Post to accounting ledger — non-blocking: if this fails, the sale
  // itself has already succeeded and should not be rolled back for it.
  try {
    await postSaleEntry(
      supabase,
      input.organizationId,
      invoice.id,
      total,
      input.amountPaid,
      costOfGoods
    );
  } catch (err) {
    console.error("Accounting entry failed for sale:", err);
  }

  return invoice;
}