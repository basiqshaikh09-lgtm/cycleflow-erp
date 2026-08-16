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

  const body = await request.json();
  const { organizationId, email, password, fullName, role } = body;

  if (!organizationId || !email || !password || !fullName || !role) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  const { data: callerMembership } = await supabase
    .from("org_members")
    .select("role")
    .eq("user_id", user.id)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (!callerMembership || !["owner", "admin"].includes(callerMembership.role)) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const admin = createAdminClient();

  const { data: newUser, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (createError || !newUser.user) {
    const message = (createError?.message ?? "").toLowerCase();
    if (message.includes("already been registered") || message.includes("already registered") || message.includes("already exists")) {
      return NextResponse.json(
        { error: "This email already has a CycleFlow account. Adding an existing person to a second shop isn't supported yet — use a different email for this shop." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: createError?.message || "Failed to create user" }, { status: 400 });
  }

  const { error: memberError } = await admin.from("org_members").insert({
    organization_id: organizationId,
    user_id: newUser.user.id,
    role,
    full_name: fullName,
    email,
  });

  if (memberError) {
    return NextResponse.json({ error: memberError.message }, { status: 400 });
  }

  return NextResponse.json({ success: true });
}