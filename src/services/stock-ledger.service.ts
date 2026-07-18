import { SupabaseClient } from "@supabase/supabase-js";

interface StockMovementInput {
  organizationId: string;
  productId: string;
  warehouseId: string;
  type: string; // 'opening' | 'purchase' | 'sale' | 'adjustment' | 'damaged' | 'found' | 'transfer_in' | 'transfer_out'
  quantity: number; // positive = stock in, negative = stock out
  notes?: string;
  referenceType?: string;
  referenceId?: string;
}

// Records a stock movement AND keeps products.stock in sync.
export async function recordStockMovement(
  supabase: SupabaseClient,
  input: StockMovementInput
) {
  const { data: product, error: productError } = await supabase
    .from("products")
    .select("stock")
    .eq("id", input.productId)
    .single();

  if (productError) throw productError;

  const newBalance = (product.stock ?? 0) + input.quantity;

  const { error: ledgerError } = await supabase.from("stock_ledger").insert({
    organization_id: input.organizationId,
    product_id: input.productId,
    warehouse_id: input.warehouseId,
    type: input.type,
    quantity: input.quantity,
    balance_after: newBalance,
    notes: input.notes,
    reference_type: input.referenceType,
    reference_id: input.referenceId,
  });

  if (ledgerError) throw ledgerError;

  const { error: updateError } = await supabase
    .from("products")
    .update({ stock: newBalance })
    .eq("id", input.productId);

  if (updateError) throw updateError;

  return newBalance;
}