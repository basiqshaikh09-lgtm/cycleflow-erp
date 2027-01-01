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

// The login of a person whom this shop removed earlier (marked by /api/team/remove) and who has no shop now.
async function findRemovedMember(admin: ReturnType<typeof createAdminClient>, email: string, organizationId: string): Promise<string | null> {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return null;
    const user = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (user) {
      if (user.app_metadata?.removed_from !== organizationId) return null;
      const { count, error: countError } = await admin.from("org_members").select("id", { count: "exact", head: true }).eq("user_id", user.id);
      return !countError && count === 0 ? user.id : null;
    }
    if (data.users.length < 1000) return null;
  }
  return null;
}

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
  let userId = newUser?.user?.id ?? null;
  const isNew = userId !== null;

  if (!userId) {
    const message = (createError?.message ?? "").toLowerCase();
    if (!message.includes("already been registered") && !message.includes("already registered") && !message.includes("already exists")) {
      return NextResponse.json({ error: createError?.message || "Failed to create user" }, { status: 400 });
    }
    // Someone this same shop removed earlier, and who belongs to no shop now, can come back with a new password.
    userId = await findRemovedMember(admin, email, organizationId);
    if (!userId) {
      return NextResponse.json(
        { error: "This email already has a CycleFlow account. Adding an existing person to a second shop isn't supported yet. Use a different email for this shop." },
        { status: 409 }
      );
    }
    const { error: backError } = await admin.auth.admin.updateUserById(userId, { password, app_metadata: { removed_from: null } });
    if (backError) return NextResponse.json({ error: backError.message }, { status: 400 });
  }

  const { error: memberError } = await admin.from("org_members").insert({
    organization_id: organizationId,
    user_id: userId,
    role,
    full_name: fullName,
    email,
  });

  if (memberError) {
    // Don't leave a login behind that belongs to no shop.
    if (isNew) await admin.auth.admin.deleteUser(userId);
    else await admin.auth.admin.updateUserById(userId, { app_metadata: { removed_from: organizationId } });
    return NextResponse.json({ error: memberError.message }, { status: 400 });
  }

  const { error: logError } = await admin.from("audit_log").insert({
    organization_id: organizationId, user_id: user.id, user_name: callerMembership.full_name || user.email || null,
    action: "added", entity: "team member", entity_name: fullName, changes: [{ field: "role", from: null, to: role }],
  });
  if (logError) console.error("Could not write the history line:", logError.message);

  return NextResponse.json({ success: true });
}