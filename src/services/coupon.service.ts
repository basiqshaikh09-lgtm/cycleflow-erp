import { SupabaseClient } from "@supabase/supabase-js";

export async function validateCoupon(
  supabase: SupabaseClient,
  organizationId: string,
  code: string,
  subtotal: number
) {
  const { data: coupon } = await supabase
    .from("coupons")
    .select("*")
    .eq("organization_id", organizationId)
    .eq("code", code.toUpperCase())
    .eq("active", true)
    .maybeSingle();

  if (!coupon) return { valid: false, discount: 0, message: "Invalid or inactive coupon code." };

  const discount =
    coupon.discount_type === "percent"
      ? (subtotal * Number(coupon.discount_value)) / 100
      : Number(coupon.discount_value);

  return { valid: true, discount: Math.min(discount, subtotal), message: `Coupon applied: ${code}` };
}