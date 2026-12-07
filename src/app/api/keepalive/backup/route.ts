import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildBackup, XLSX_MIME } from "@/lib/backup";
import { todayIST } from "@/lib/dates";

export const runtime = "nodejs";
export const maxDuration = 60;

const KEEP_LAST = 14;
const MAX_SHOPS_PER_RUN = 10;
const TIME_BUDGET_MS = 45000;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");

  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const started = Date.now();
  const admin = createAdminClient();

  const { data: orgs, error: orgError } = await admin
    .from("organizations")
    .select("id, name")
    .eq("auto_backup_enabled", true);

  if (orgError) {
    return NextResponse.json({ ok: false, error: "Could not list shops" }, { status: 500 });
  }

  const { data: existing } = await admin
    .from("backup_files")
    .select("organization_id, created_at")
    .eq("kind", "auto")
    .order("created_at", { ascending: false })
    .limit(5000);

  const latestByOrg = new Map<string, number>();
  for (const row of existing ?? []) {
    if (!latestByOrg.has(row.organization_id)) {
      latestByOrg.set(row.organization_id, new Date(row.created_at).getTime());
    }
  }

  const cutoff = Date.now() - 20 * 60 * 60 * 1000;
  const pending = (orgs ?? [])
    .filter((o) => (latestByOrg.get(o.id) ?? 0) < cutoff)
    .sort((a, b) => (latestByOrg.get(a.id) ?? 0) - (latestByOrg.get(b.id) ?? 0))
    .slice(0, MAX_SHOPS_PER_RUN);

  const stamp = todayIST();
  let backedUp = 0;
  const failed: string[] = [];

  for (const org of pending) {
    if (Date.now() - started > TIME_BUDGET_MS) break;

    try {
      const { buffer, skipped } = await buildBackup(admin, org.id, org.name ?? "Shop");
      const path = `${org.id}/auto-${stamp}.xlsx`;

      const { error: uploadError } = await admin.storage
        .from("backups")
        .upload(path, buffer, { contentType: XLSX_MIME, upsert: true });
      if (uploadError) throw new Error(uploadError.message);

      await admin.from("backup_files").delete().eq("organization_id", org.id).eq("file_path", path);
      const { error: insertError } = await admin.from("backup_files").insert({
        organization_id: org.id,
        file_path: path,
        file_name: `CycleFlow-${stamp}.xlsx`,
        size_bytes: buffer.length,
        kind: "auto",
        note: skipped.length > 0 ? `${skipped.length} section(s) could not be included` : null,
      });
      if (insertError) throw new Error(insertError.message);

      const { data: files } = await admin
        .from("backup_files")
        .select("id, file_path")
        .eq("organization_id", org.id)
        .eq("kind", "auto")
        .order("created_at", { ascending: false });

      const old = (files ?? []).slice(KEEP_LAST);
      if (old.length > 0) {
        await admin.storage.from("backups").remove(old.map((f) => f.file_path));
        await admin.from("backup_files").delete().in("id", old.map((f) => f.id));
      }

      backedUp += 1;
    } catch (err) {
      console.error(`Automatic backup failed for ${org.id}:`, err);
      failed.push(org.id);
    }
  }

  return NextResponse.json({
    ok: failed.length === 0,
    backedUp,
    failed: failed.length,
    waiting: Math.max(pending.length - backedUp - failed.length, 0),
  });
}