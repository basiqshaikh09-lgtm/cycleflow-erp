import { SupabaseClient } from "@supabase/supabase-js";
import { postSaleEntry } from "./accounting.service";
import { GST_RATES, computeInclusiveTotals, roundMoney } from "@/lib/money";

export interface SaleLineItem {
  product_id: string;
  quantity: number;
  unit_price: number; // selling price, GST included
}

export interface CreateSaleInput {
  organizationId: string;
  customerId?: string;
  items: SaleLineItem[];
  discount: number;
  taxPercent?: number;
  paymentMethod: string;
  amountPaid: number;
  notes?: string;
  type?: "invoice" | "quotation" | "sales_order";
  validUntil?: string;
  idempotencyKey?: string;
}

export async function createSalesInvoice(
  supabase: SupabaseClient,
  input: CreateSaleInput
) {
  const type = input.type ?? "invoice";

  if (type !== "invoice") {
    if (input.taxPercent !== undefined && !(GST_RATES as readonly number[]).includes(input.taxPercent)) {
      throw new Error("That tax rate isn't a valid GST percentage (0%, 5%, 18%, or 40%).");
    }

    // Each product's own GST rate is used, exactly like a real invoice.
    const ids = Array.from(new Set(input.items.map((i) => i.product_id)));
    const { data: productRows } = await supabase
      .from("products")
      .select("id, gst_rate")
      .eq("organization_id", input.organizationId)
      .in("id", ids);
    const rateOf = new Map((productRows ?? []).map((p) => [p.id as string, Number(p.gst_rate ?? 18)]));
    const lineRate = (productId: string) => input.taxPercent ?? rateOf.get(productId) ?? 18;

    const totals = computeInclusiveTotals(
      input.items.map((i) => ({ amount: i.quantity * i.unit_price, gstRate: lineRate(i.product_id) })),
      input.discount
    );
    if (totals.discountTooHigh) throw new Error("The discount is more than the document amount.");

    const prefix = type === "quotation" ? "QUO" : "SO";

    const { data: invoiceNumber, error: numberError } = await supabase.rpc("next_document_number", {
      p_organization_id: input.organizationId,
      p_counter_type: type,
      p_prefix: prefix,
    });
    if (numberError || !invoiceNumber) throw numberError ?? new Error("Failed to generate document number");

    const { data: invoice, error } = await supabase
      .from("sales_invoices")
      .insert({
        organization_id: input.organizationId,
        invoice_number: invoiceNumber,
        customer_id: input.customerId ?? null,
        type,
        valid_until: input.validUntil ?? null,
        subtotal: totals.gross,
        discount: totals.discount,
        tax: totals.tax,
        taxable_value: totals.taxable,
        total: totals.total,
        round_off: totals.roundOff,
        amount_paid: 0,
        amount_due: 0,
        notes: input.notes,
      })
      .select()
      .single();

    if (error) throw error;

    const itemRows = input.items.map((item) => ({
      invoice_id: invoice.id,
      product_id: item.product_id,
      quantity: item.quantity,
      unit_price: item.unit_price,
      total: item.quantity * item.unit_price,
      tax_rate: lineRate(item.product_id),
    }));

    const { error: itemsError } = await supabase.from("sales_invoice_items").insert(itemRows);
    if (itemsError) throw itemsError;
    return invoice;
  }

  const { data: invoiceId, error } = await supabase.rpc("complete_sale", {
    p_organization_id: input.organizationId,
    p_customer_id: input.customerId ?? null,
    p_items: input.items,
    p_discount: input.discount,
    p_payment_method: input.paymentMethod,
    p_amount_paid: input.amountPaid,
    p_idempotency_key: input.idempotencyKey ?? null,
    p_override_tax_percent: input.taxPercent ?? null,
  });

  if (error) throw error;

  const { data: invoice } = await supabase
    .from("sales_invoices")
    .select("*")
    .eq("id", invoiceId)
    .single();

  try {
    const costOfGoods = await computeCostOfGoods(supabase, input.items);
    await postSaleEntry(
      supabase,
      input.organizationId,
      invoiceId,
      Number(invoice!.total),
      Number(invoice!.amount_paid),
      costOfGoods
    );
  } catch (err: any) {
    console.error("Accounting entry failed for sale:", err);
    await supabase.from("accounting_failures").insert({
      organization_id: input.organizationId,
      reference_type: "sale",
      reference_id: invoiceId,
      error_message: err?.message ?? "Unknown accounting error",
    });
  }

  return invoice;
}

async function computeCostOfGoods(supabase: SupabaseClient, items: SaleLineItem[]) {
  let cost = 0;
  for (const item of items) {
    const { data: product } = await supabase.from("products").select("purchase_price").eq("id", item.product_id).single();
    if (product) cost += item.quantity * Number(product.purchase_price);
  }
  return cost;
}

export async function convertQuotationToInvoice(
  supabase: SupabaseClient,
  quotationId: string,
  paymentMethod: string,
  amountPaid: number
) {
  const { data: quotation, error: fetchError } = await supabase.from("sales_invoices").select("*").eq("id", quotationId).single();
  if (fetchError || !quotation) throw fetchError ?? new Error("Quotation not found");
  if (quotation.converted_to_invoice_id) throw new Error("This document has already been converted.");

  const { data: items, error: itemsFetchError } = await supabase
    .from("sales_invoice_items")
    .select("product_id, quantity, unit_price")
    .eq("invoice_id", quotationId);

  if (itemsFetchError || !items) throw itemsFetchError;

  // Quotations made before GST-inclusive pricing had GST added on top of their prices.
  // Scale those up so the invoice total matches what was quoted.
  const net = Number(quotation.subtotal) - Number(quotation.discount);
  const quotedTotal = Number(quotation.total);
  const legacyOnTop = net > 0 && Math.abs(quotedTotal - net) > 1;
  const factor = legacyOnTop ? quotedTotal / net : 1;

  const newInvoice = await createSalesInvoice(supabase, {
    organizationId: quotation.organization_id,
    customerId: quotation.customer_id ?? undefined,
    items: items.map((i) => ({
      product_id: i.product_id,
      quantity: i.quantity,
      unit_price: Math.round(Number(i.unit_price) * factor * 10000) / 10000,
    })),
    discount: roundMoney(Number(quotation.discount) * factor),
    paymentMethod,
    amountPaid,
    type: "invoice",
    idempotencyKey: quotationId,
  });

  const { error: markError } = await supabase.rpc("mark_quotation_converted", {
    p_quotation_id: quotationId,
    p_invoice_id: newInvoice.id,
  });
  if (markError) throw markError;

  return newInvoice;
}