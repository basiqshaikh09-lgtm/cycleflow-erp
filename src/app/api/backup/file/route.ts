import { NextResponse } from "next/server";
import { getCurrentOrg } from "@/lib/get-current-org";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  const { supabase, org, role } = await getCurrentOrg();

  if (role !== "owner" && role !== "admin") {
    return NextResponse.json({ error: "Only owners and admins can download backups." }, { status: 403 });
  }

  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "Invalid backup." }, { status: 400 });
  }

  const { data: file } = await supabase
    .from("backup_files")
    .select("file_path, file_name")
    .eq("id", id)
    .eq("organization_id", org.id)
    .maybeSingle();

  if (!file) {
    return NextResponse.json({ error: "That backup was not found." }, { status: 404 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from("backups")
    .createSignedUrl(file.file_path, 120, { download: file.file_name });

  if (error || !data?.signedUrl) {
    return NextResponse.json({ error: "Couldn't open that backup." }, { status: 500 });
  }

  return NextResponse.redirect(data.signedUrl);
}