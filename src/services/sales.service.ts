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
  type?: "invoice" | "quotation" | "sales_order";
  validUntil?: string;
}

export async function createSalesInvoice(
  supabase: SupabaseClient,
  input: CreateSaleInput
) {
  const type = input.type ?? "invoice";
  const isDocumentOnly = type !== "invoice";

  const subtotal = input.items.reduce(
    (sum, item) => sum + item.quantity * item.unit_price,
    0
  );
  const afterDiscount = subtotal - input.discount;
  const tax = (afterDiscount * input.taxPercent) / 100;
  const total = afterDiscount + tax;
  const amountPaid = isDocumentOnly ? 0 : input.amountPaid;
  const amountDue = total - amountPaid;

  const prefix = type === "quotation" ? "QUO" : type === "sales_order" ? "SO" : "INV";
  const invoiceNumber = `${prefix}-${Date.now()}`;

  const { data: invoice, error: invoiceError } = await supabase
    .from("sales_invoices")
    .insert({
      organization_id: input.organizationId,
      invoice_number: invoiceNumber,
      customer_id: input.customerId ?? null,
      type,
      valid_until: input.validUntil ?? null,
      subtotal,
      discount: input.discount,
      tax,
      total,
      amount_paid: amountPaid,
      amount_due: isDocumentOnly ? 0 : amountDue,
      payment_method: isDocumentOnly ? null : input.paymentMethod,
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

  // Quotations and Sales Orders don't touch stock or accounting —
  // only real invoices do.
  if (isDocumentOnly) {
    return invoice;
  }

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

  try {
    await postSaleEntry(
      supabase,
      input.organizationId,
      invoice.id,
      total,
      amountPaid,
      costOfGoods
    );
  } catch (err) {
    console.error("Accounting entry failed for sale:", err);
  }

  return invoice;
}

export async function convertQuotationToInvoice(
  supabase: SupabaseClient,
  quotationId: string,
  paymentMethod: string,
  amountPaid: number
) {
  const { data: quotation, error: fetchError } = await supabase
    .from("sales_invoices")
    .select("*")
    .eq("id", quotationId)
    .single();

  if (fetchError || !quotation) throw fetchError ?? new Error("Quotation not found");
  if (quotation.converted_to_invoice_id) {
    throw new Error("This document has already been converted.");
  }

  const { data: items, error: itemsFetchError } = await supabase
    .from("sales_invoice_items")
    .select("product_id, quantity, unit_price")
    .eq("invoice_id", quotationId);

  if (itemsFetchError || !items) throw itemsFetchError;

  const taxPercent = Number(quotation.subtotal) > 0
    ? (Number(quotation.tax) / (Number(quotation.subtotal) - Number(quotation.discount))) * 100
    : 0;

  const newInvoice = await createSalesInvoice(supabase, {
    organizationId: quotation.organization_id,
    customerId: quotation.customer_id ?? undefined,
    items: items.map((i) => ({
      product_id: i.product_id,
      quantity: i.quantity,
      unit_price: Number(i.unit_price),
    })),
    discount: Number(quotation.discount),
    taxPercent,
    paymentMethod,
    amountPaid,
    type: "invoice",
  });

  await supabase
    .from("sales_invoices")
    .update({ converted_to_invoice_id: newInvoice.id })
    .eq("id", quotationId);

  return newInvoice;
}