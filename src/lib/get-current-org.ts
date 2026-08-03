import { createClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export async function getCurrentOrg() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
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