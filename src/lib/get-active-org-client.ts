import type { SupabaseClient } from "@supabase/supabase-js";

// Standard way for a "use client" component to find the current shop and the person's role in it.
// The dashboard frame already got both from the server, so it remembers them here and the forms
// open at once, instead of asking Supabase again (that was three questions, one after the other).
// This only decides what the screen shows. The database checks every save by itself.
export interface MyShop {
  orgId: string;
  role: string | null;
  userName?: string | null;
}

let remembered: MyShop | null = null;

export function rememberShop(shop: MyShop): void {
  // never on the server: there, this memory would be shared between different people
  if (typeof window !== "undefined") remembered = shop;
}

function cookieShopId(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|; )active_org_id=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export async function getMyShop(supabase: SupabaseClient): Promise<MyShop | null> {
  const chosen = cookieShopId();
  if (remembered && (!chosen || chosen === remembered.orgId)) return remembered;

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: memberships } = await supabase.from("org_members").select("organization_id, role").eq("user_id", user.id);
  if (!memberships || memberships.length === 0) return null;
  const mine = memberships.find((m) => m.organization_id === chosen) ?? memberships[0];
  return { orgId: mine.organization_id, role: mine.role ?? null };
}

export async function getMyActiveOrgId(supabase: SupabaseClient): Promise<string | null> {
  return (await getMyShop(supabase))?.orgId ?? null;
}
