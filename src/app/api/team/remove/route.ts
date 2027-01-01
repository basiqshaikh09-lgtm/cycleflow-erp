import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { teamRemoveLimiter } from "@/lib/rate-limit";

const removeMemberSchema = z.object({
  organizationId: z.string().uuid(),
  memberId: z.string().uuid(),
});

export async function POST(request: Request) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { success } = await teamRemoveLimiter.limit(user.id);
  if (!success) {
    return NextResponse.json({ error: "Too many requests. Please wait a bit before removing more team members." }, { status: 429 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const parsed = removeMemberSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  }
  const { organizationId, memberId } = parsed.data;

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

  const { data: targetMember, error: targetError } = await admin
    .from("org_members")
    .select("user_id, role, full_name, email")
    .eq("id", memberId)
    .eq("organization_id", organizationId)
    .single();

  if (targetError || !targetMember) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  if (targetMember.role === "owner") {
    return NextResponse.json({ error: "The organization owner cannot be removed." }, { status: 400 });
  }

  if (targetMember.role === "admin" && callerMembership.role !== "owner") {
    return NextResponse.json({ error: "Only the owner can remove an admin." }, { status: 403 });
  }

  const { error } = await admin
    .from("org_members")
    .delete()
    .eq("id", memberId)
    .eq("organization_id", organizationId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  // Remember that this login was made by this shop, so the same email can be added here again later.
  const { count: otherShops } = await admin.from("org_members").select("id", { count: "exact", head: true }).eq("user_id", targetMember.user_id);
  if (otherShops === 0) {
    const { error: markError } = await admin.auth.admin.updateUserById(targetMember.user_id, { app_metadata: { removed_from: organizationId } });
    if (markError) console.error("Could not mark the removed login:", markError.message);
  }

  const { error: logError } = await admin.from("audit_log").insert({
    organization_id: organizationId, user_id: user.id, user_name: callerMembership.full_name || user.email || null,
    action: "deleted", entity: "team member", entity_name: targetMember.full_name || targetMember.email || null,
    changes: [{ field: "role", from: targetMember.role, to: null }],
  });
  if (logError) console.error("Could not write the history line:", logError.message);

  return NextResponse.json({ success: true });
}