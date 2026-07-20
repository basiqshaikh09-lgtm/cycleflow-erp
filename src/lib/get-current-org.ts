import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export async function getCurrentOrg() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: membership } = await supabase
    .from("org_members")
    .select("role, organizations(*)")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!membership || !membership.organizations) {
    redirect("/onboarding");
  }

  return {
    supabase,
    user,
    org: membership.organizations as any,
    role: membership.role as string,
  };
}