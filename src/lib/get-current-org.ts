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

  const { data: org } = await supabase
    .from("organizations")
    .select("*")
    .eq("owner_id", user.id)
    .maybeSingle();

  if (!org) {
    redirect("/onboarding");
  }

  return { supabase, user, org };
}