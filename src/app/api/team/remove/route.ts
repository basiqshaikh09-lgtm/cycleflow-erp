import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { data: callerMembership } = await supabase
    .from("org_members")
    .select("organization_id, role")
    .eq("user_id", user.id)
    .maybeSingle();

  if (
    !callerMembership ||
    !["owner", "admin"].includes(callerMembership.role)
  ) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const { memberId } = await request.json();

  const admin = createAdminClient();

  const { error } = await admin
    .from("org_members")
    .delete()
    .eq("id", memberId)
    .eq("organization_id", callerMembership.organization_id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ success: true });
}