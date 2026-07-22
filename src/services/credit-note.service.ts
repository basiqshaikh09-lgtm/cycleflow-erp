import { SupabaseClient } from "@supabase/supabase-js";
import { recordStockMovement } from "./stock-ledger.service";
import { getOrCreateDefaultWarehouse } from "./warehouse.service";
import { postJournalEntry } from "./accounting.service";

export interface ReturnLineItem {
  product_id: string;
  quantity: number;
  unit_price: number;
}

export async function createCreditNote(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    salesInvoiceId: string;
    customerId?: string;
    reason?: string;
    items: ReturnLineItem[];
  }
) {
  const total = input.items.reduce((sum, i) => sum + i.quantity * i.unit_price, 0);
  const creditNoteNumber = `CN-${Date.now()}`;

  const { data: creditNote, error } = await supabase
    .from("credit_notes")
    .insert({
      organization_id: input.organizationId,
      sales_invoice_id: input.salesInvoiceId,
      customer_id: input.customerId ?? null,
      credit_note_number: creditNoteNumber,
      reason: input.reason,
      total,
    })
    .select()
    .single();

  if (error) throw error;

  const itemRows = input.items.map((item) => ({
    credit_note_id: creditNote.id,
    product_id: item.product_id,
    quantity: item.quantity,
    unit_price: item.unit_price,
    total: item.quantity * item.unit_price,
  }));

  const { error: itemsError } = await supabase.from("credit_note_items").insert(itemRows);
  if (itemsError) throw itemsError;

  const warehouse = await getOrCreateDefaultWarehouse(supabase, input.organizationId);

  let costTotal = 0;

  for (const item of input.items) {
    await recordStockMovement(supabase, {
      organizationId: input.organizationId,
      productId: item.product_id,
      warehouseId: warehouse.id,
      type: "return",
      quantity: Math.abs(item.quantity),
      referenceType: "credit_note",
      referenceId: creditNote.id,
    });

    const { data: product } = await supabase
      .from("products")
      .select("purchase_price")
      .eq("id", item.product_id)
      .single();

    if (product) {
      costTotal += item.quantity * Number(product.purchase_price);
    }
  }

  if (input.customerId) {
    const { data: customer } = await supabase
      .from("customers")
      .select("pending_amount")
      .eq("id", input.customerId)
      .single();

    if (customer) {
      const newPending = Math.max(0, (customer.pending_amount ?? 0) - total);
      await supabase.from("customers").update({ pending_amount: newPending }).eq("id", input.customerId);
    }
  }

  try {
    const lines = [
      { accountCode: "4000", debit: total }, // reduce revenue
      { accountCode: "1100", credit: total }, // reduce receivable (or cash if paid)
    ];
    if (costTotal > 0) {
      lines.push({ accountCode: "1200", debit: costTotal }); // restock inventory value
      lines.push({ accountCode: "5000", credit: costTotal }); // reverse COGS
    }
    await postJournalEntry(
      supabase,
      input.organizationId,
      "Credit note / return",
      lines,
      "credit_note",
      creditNote.id
    );
  } catch (err) {
    console.error("Accounting entry failed for credit note:", err);
  }

  return creditNote;
}