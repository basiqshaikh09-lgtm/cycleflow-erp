import { NextResponse } from "next/server";
import { getCurrentOrg } from "@/lib/get-current-org";
import { buildBackup, toArrayBuffer, XLSX_MIME } from "@/lib/backup";
import { safeFileName } from "@/lib/backup-format";
import { backupLimiter } from "@/lib/rate-limit";
import { todayIST } from "@/lib/dates";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET() {
  const { supabase, org, role } = await getCurrentOrg();

  if (role !== "owner" && role !== "admin") {
    return NextResponse.json({ error: "Only owners and admins can download backups." }, { status: 403 });
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  }

  const { success } = await backupLimiter.limit(user.id);
  if (!success) {
    return NextResponse.json({ error: "You've downloaded several backups just now. Please try again in a while." }, { status: 429 });
  }

  try {
    const { buffer } = await buildBackup(supabase, org.id, org.name);

    await supabase
      .from("organizations")
      .update({ last_backup_at: new Date().toISOString() })
      .eq("id", org.id);

    return new NextResponse(toArrayBuffer(buffer), {
      status: 200,
      headers: {
        "Content-Type": XLSX_MIME,
        "Content-Disposition": `attachment; filename="CycleFlow-${safeFileName(org.name)}-${todayIST()}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Backup failed:", err);
    return NextResponse.json({ error: "Backup failed. Please try again." }, { status: 500 });
  }
}