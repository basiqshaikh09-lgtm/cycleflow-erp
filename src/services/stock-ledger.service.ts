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
  const { data, error } = await supabase.rpc("adjust_stock", {
    p_organization_id: input.organizationId,
    p_product_id: input.productId,
    p_warehouse_id: input.warehouseId,
    p_delta: input.quantity,
    p_type: input.type,
    p_reference_type: input.referenceType ?? null,
    p_reference_id: input.referenceId ?? null,
    p_notes: input.notes ?? null,
  });

  if (error) throw error;
  return data as number;
}