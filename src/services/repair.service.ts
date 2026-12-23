import { SupabaseClient } from "@supabase/supabase-js";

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
  const { error } = await supabase.rpc("add_repair_part", {
    p_organization_id: input.organizationId,
    p_repair_id: input.repairId,
    p_product_id: input.productId,
    p_quantity: input.quantity,
    p_cost: input.cost,
  });

  if (error) throw error;
}

export async function setRepairDiscount(supabase: SupabaseClient, repairId: string, discount: number) {
  const { error } = await supabase.rpc("set_repair_discount", { p_repair_id: repairId, p_discount: discount });
  if (error) throw error;
}

export async function updateRepairStatus(
  supabase: SupabaseClient,
  input: { repairId: string; status: string; note?: string }
) {
  const { error } = await supabase.from("repair_tickets").update({ status: input.status }).eq("id", input.repairId);
  if (error) throw error;

  await supabase.from("repair_status_logs").insert({ repair_id: input.repairId, status: input.status, note: input.note });
}