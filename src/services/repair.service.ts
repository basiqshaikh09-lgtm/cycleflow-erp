import { SupabaseClient } from "@supabase/supabase-js";
import { recordStockMovement } from "./stock-ledger.service";
import { getOrCreateDefaultWarehouse } from "./warehouse.service";

export interface CreateRepairInput {
  organizationId: string;
  customerId: string;
  cycleDetails?: string;
  problem: string;
  mechanicId?: string;
  estimatedCost?: number;
  laborCost: number;
  warrantyDays?: number;
}

export async function createRepairTicket(
  supabase: SupabaseClient,
  input: CreateRepairInput
) {
  const { data: { user } } = await supabase.auth.getUser();

  const { data: ticket, error } = await supabase
    .from("repair_tickets")
    .insert({
      organization_id: input.organizationId,
      customer_id: input.customerId,
      cycle_details: input.cycleDetails,
      problem: input.problem,
      mechanic_id: input.mechanicId || null,
      estimated_cost: input.estimatedCost,
      labor_cost: input.laborCost,
      warranty_days: input.warrantyDays ?? 0,
      status: "received",
      created_by: user?.id ?? null,
    })
    .select()
    .single();

  if (error) throw error;

  await supabase.from("repair_status_logs").insert({
    repair_id: ticket.id,
    status: "received",
    note: "Repair ticket created",
  });

  return ticket;
}

export async function addRepairPart(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    repairId: string;
    productId: string;
    quantity: number;
    cost: number;
  }
) {
  const { error: partError } = await supabase.from("repair_parts").insert({
    repair_id: input.repairId,
    product_id: input.productId,
    quantity: input.quantity,
    cost: input.cost,
  });

  if (partError) throw partError;

  const warehouse = await getOrCreateDefaultWarehouse(supabase, input.organizationId);

  await recordStockMovement(supabase, {
    organizationId: input.organizationId,
    productId: input.productId,
    warehouseId: warehouse.id,
    type: "repair",
    quantity: -Math.abs(input.quantity),
    referenceType: "repair_ticket",
    referenceId: input.repairId,
  });

  const { data: ticket } = await supabase.from("repair_tickets").select("actual_cost").eq("id", input.repairId).single();
  if (ticket) {
    await supabase.from("repair_tickets").update({ actual_cost: (ticket.actual_cost ?? 0) + input.quantity * input.cost }).eq("id", input.repairId);
  }
}

export async function updateRepairStatus(
  supabase: SupabaseClient,
  input: { repairId: string; status: string; note?: string }
) {
  const { error } = await supabase.from("repair_tickets").update({ status: input.status }).eq("id", input.repairId);
  if (error) throw error;

  await supabase.from("repair_status_logs").insert({ repair_id: input.repairId, status: input.status, note: input.note });
}