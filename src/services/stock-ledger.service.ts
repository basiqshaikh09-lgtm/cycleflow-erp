import { SupabaseClient } from "@supabase/supabase-js";

interface StockMovementInput {
  organizationId: string;
  productId: string;
  warehouseId: string;
  type: string;
  quantity: number;
  notes?: string;
  referenceType?: string;
  referenceId?: string;
}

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

  const { data: { user } } = await supabase.auth.getUser();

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
    created_by: user?.id ?? null,
  });

  if (ledgerError) throw ledgerError;

  const { error: updateError } = await supabase
    .from("products")
    .update({ stock: newBalance })
    .eq("id", input.productId);

  if (updateError) throw updateError;

  return newBalance;
}