import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");

  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();

  const { error: orgError } = await admin
    .from("organizations")
    .select("id", { count: "exact", head: true });

  const { error: productError } = await admin
    .from("products")
    .select("id", { count: "exact", head: true });

  if (orgError || productError) {
    return NextResponse.json({ ok: false, error: "Database check failed" }, { status: 500 });
  }

  return NextResponse.json({ ok: true, checkedAt: new Date().toISOString() });
}
