import type { SupabaseClient } from "@supabase/supabase-js";
import { isUpiId, upiLink } from "./upi";

// A bill shows a UPI QR only while money is still due, and only for that amount,
// so nobody is asked to pay a bill twice.
export async function getUpiDue(supabase: SupabaseClient, invoice: any): Promise<{ link: string; amount: number; upiId: string } | null> {
  const amount = Math.round(Number(invoice.amount_due ?? 0) * 100) / 100;
  if (!["invoice", "opening"].includes(invoice.type) || !(amount >= 1)) return null;
  // asked separately: if this fails, the bill must still open
  const { data } = await supabase.from("organizations").select("name, upi_id").eq("id", invoice.organization_id).maybeSingle();
  if (!data?.upi_id || !isUpiId(data.upi_id)) return null;
  return { link: upiLink({ upiId: data.upi_id, shopName: data.name, amount, note: `Bill ${invoice.invoice_number}` }), amount, upiId: data.upi_id };
}
