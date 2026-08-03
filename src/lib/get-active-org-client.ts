import type { SupabaseClient } from "@supabase/supabase-js";

// Standard way for a "use client" component to find the current org id.
// Replaces the old, broken `organizations.owner_id = auth.uid()` pattern,
// which only worked for the org owner and only ever supported one shop.
export async function getMyActiveOrgId(
  supabase: SupabaseClient
): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: memberships } = await supabase
    .from("org_members")
    .select("organization_id")
    .eq("user_id", user.id);

  if (!memberships || memberships.length === 0) return null;

  const cookieMatch =
    typeof document !== "undefined"
      ? document.cookie.match(/(?:^|; )active_org_id=([^;]*)/)
      : null;
  const cookieOrgId = cookieMatch ? decodeURIComponent(cookieMatch[1]) : null;

  if (cookieOrgId && memberships.some((m) => m.organization_id === cookieOrgId)) {
    return cookieOrgId;
  }

  return memberships[0].organization_id;
}