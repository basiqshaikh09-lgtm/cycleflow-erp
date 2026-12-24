import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { teamCreateLimiter } from "@/lib/rate-limit";

const createMemberSchema = z.object({
  organizationId: z.string().uuid(),
  email: z.string().email(),
  password: z.string().min(8),
  fullName: z.string().min(1).max(200),
  role: z.enum(["admin", "manager", "staff", "mechanic", "accountant"]),
});

export async function POST(request: Request) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { success } = await teamCreateLimiter.limit(user.id);
  if (!success) {
    return NextResponse.json({ error: "Too many requests. Please wait a bit before adding more team members." }, { status: 429 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const parsed = createMemberSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  }
  const { organizationId, email, password, fullName, role } = parsed.data;

  const { data: callerMembership } = await supabase
    .from("org_members")
    .select("role, full_name")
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
        { error: "This email already has a CycleFlow account. Adding an existing person to a second shop isn't supported yet. Use a different email for this shop." },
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
    // Don't leave a login behind that belongs to no shop.
    await admin.auth.admin.deleteUser(newUser.user.id);
    return NextResponse.json({ error: memberError.message }, { status: 400 });
  }

  const { error: logError } = await admin.from("audit_log").insert({
    organization_id: organizationId, user_id: user.id, user_name: callerMembership.full_name || user.email || null,
    action: "added", entity: "team member", entity_name: fullName, changes: [{ field: "role", from: null, to: role }],
  });
  if (logError) console.error("Could not write the history line:", logError.message);

  return NextResponse.json({ success: true });
}