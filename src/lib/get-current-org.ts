import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

async function loadCurrentOrg() {
  const supabase = await createClient();

  // getClaims() checks the login token here, with the project's signing keys, instead of asking
  // Supabase on every page. The next lookup and every other query are still checked by the database.
  const { data: claims } = await supabase.auth.getClaims();
  const user = claims?.claims?.sub ? { id: claims.claims.sub, email: claims.claims.email } : null;

  if (!user) {
    // "expired" lets the middleware show the login page even though the old login token still
    // looks valid (cancelled session); without it the two would bounce forever
    redirect("/login?expired=1");
  }

  const { data: memberships } = await supabase
    .from("org_members")
    .select("organization_id, role, full_name, organizations(*)")
    .eq("user_id", user.id);

  if (!memberships || memberships.length === 0) {
    redirect("/onboarding");
  }

  const cookieStore = await cookies();
  const activeOrgId = cookieStore.get("active_org_id")?.value;

  let active = memberships.find((m) => m.organization_id === activeOrgId);
  if (!active) {
    active = memberships[0];
  }

  const allOrgs = memberships.map((m) => ({
    id: m.organization_id,
    name: (m.organizations as any)?.name ?? "Unnamed Shop",
    role: m.role as string,
  }));

  return {
    supabase,
    user,
    org: active.organizations as any,
    role: active.role as string,
    userName: (active.full_name as string | null)?.trim() || (user.email as string | undefined) || null,
    allOrgs,
  };
}
// cache(): the dashboard layout, a section layout and the page share one lookup per request
// instead of each asking Supabase again.
export const getCurrentOrg = cache(loadCurrentOrg);
