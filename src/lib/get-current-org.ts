import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

async function loadCurrentOrg() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    // "expired" lets the middleware show the login page even though the old login token still
    // looks valid (cancelled session); without it the two would bounce forever
    redirect("/login?expired=1");
  }

  const { data: memberships } = await supabase
    .from("org_members")
    .select("organization_id, role, organizations(*)")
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
    allOrgs,
  };
}
// cache(): the dashboard layout, a section layout and the page share one lookup per request
// instead of each asking Supabase again.
export const getCurrentOrg = cache(loadCurrentOrg);
