import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { formatFileSize } from "@/lib/backup-format";
import DownloadBackupButton from "./download-backup-button";
import AutoBackupToggle from "./auto-backup-toggle";
import ThisComputerToggle from "./this-computer-toggle";
import RestoreForm from "./restore-form";

function formatWhen(value: string | null) {
  if (!value) return null;
  return new Date(value).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function daysSince(value: string | null): number | null {
  if (!value) return null;
  return Math.floor((Date.now() - new Date(value).getTime()) / 86400000);
}

export default async function BackupPage() {
  const { supabase, org, role } = await getCurrentOrg();

  if (role !== "owner" && role !== "admin") {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">Only owners and admins can use Backup.</p>
      </div>
    );
  }

  // all at the same time, instead of one after the other
  const [{ data: orgRow }, { data: files }] = await Promise.all([
    supabase
      .from("organizations")
      .select("last_backup_at, auto_backup_enabled")
      .eq("id", org.id)
      .single(),
    supabase
      .from("backup_files")
      .select("id, file_name, size_bytes, created_at, note")
      .eq("organization_id", org.id)
      .eq("kind", "auto")
      .order("created_at", { ascending: false })
      .limit(14),
  ]);


  const { data: canRestore } = role === "owner" ? await supabase.rpc("can_restore_backup", { p_organization_id: org.id }) : { data: false };

  const lastDownload = orgRow?.last_backup_at ?? null;
  const days = daysSince(lastDownload);
  const stale = days === null || days > 7;
  const autoOn = orgRow?.auto_backup_enabled ?? true;
  const backups = files ?? [];

  return (
    <div className="max-w-xl space-y-4">
      <div>
        <Link prefetch={false} href="/settings" className="text-xs text-brand">← Back to Settings</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">Backup</h1>
        <p className="text-muted-foreground text-xs">A safety copy of everything in your shop.</p>
      </div>

      <div className="bg-card border border-border rounded-lg p-5 space-y-3">
        <div>
          <h2 className="font-semibold text-sm text-foreground">Download a backup now</h2>
          <p className="text-muted-foreground text-xs mt-0.5">
            One Excel file with your products, customers, sales, purchases, repairs and accounts.
            It opens on any phone or computer.
          </p>
        </div>

        <DownloadBackupButton />

        {lastDownload ? (
          <p className={`text-xs ${stale ? "text-amber-600" : "text-muted-foreground"}`}>
            Last downloaded: {formatWhen(lastDownload)}
            {days !== null && days > 0 ? ` (${days} day${days === 1 ? "" : "s"} ago)` : " (today)"}
          </p>
        ) : (
          <p className="text-xs text-amber-600">You haven't downloaded a backup to your own device yet.</p>
        )}
        {stale && (
          <p className="text-xs text-muted-foreground">
            Tip: download one every week and keep it on your phone, email or Google Drive.
          </p>
        )}
      </div>

      <div className="bg-card border border-border rounded-lg p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold text-sm text-foreground">Automatic daily backup</h2>
            <p className="text-muted-foreground text-xs mt-0.5">
              A copy is saved every night (around 2:30 AM). The last 14 days are kept.
            </p>
          </div>
          <AutoBackupToggle orgId={org.id} initial={autoOn} />
        </div>

        {backups.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {autoOn ? "No automatic backup yet. The first one is created tonight." : "Automatic backup is off."}
          </p>
        ) : (
          <div className="divide-y divide-border border border-border rounded-md">
            {backups.map((f) => (
              <div key={f.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                <div className="min-w-0">
                  <p className="text-foreground">{formatWhen(f.created_at)}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {formatFileSize(Number(f.size_bytes))}{f.note ? ` • ${f.note}` : ""}
                  </p>
                </div>
                <a href={`/api/backup/file?id=${f.id}`} className="text-brand font-medium whitespace-nowrap">
                  Download
                </a>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-card border border-border rounded-lg p-5 space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold text-sm text-foreground">Save each backup to this computer</h2>
            <p className="text-muted-foreground text-xs mt-0.5">
              When CycleFlow is opened on this computer, last night&apos;s backup is saved to the Downloads folder by itself. No button to press.
            </p>
          </div>
          <ThisComputerToggle orgId={org.id} latest={backups[0] ? { id: backups[0].id, file_name: backups[0].file_name } : null} />
        </div>
        <p className="text-[11px] text-muted-foreground">
          This is only for this browser on this computer. If the browser asks to allow downloads from CycleFlow, press Allow. The file has your customers and salaries in it, so don&apos;t turn this on for a shared computer.
        </p>
      </div>

      {role === "owner" && (
        <div className="bg-card border border-border rounded-lg p-5 space-y-3">
          <div>
            <h2 className="font-semibold text-sm text-foreground">Restore from a backup file</h2>
            <p className="text-muted-foreground text-xs mt-0.5">Loads everything from a backup into a new, empty shop. Bill numbers continue from where they were.</p>
          </div>
          <RestoreForm orgId={org.id} orgName={org.name} empty={canRestore === true} />
        </div>
      )}

      <div className="bg-card border border-border rounded-lg p-4 text-xs text-muted-foreground space-y-1">
        <p>Automatic backups are stored with your CycleFlow account. Download one to your own device now and then for extra safety.</p>
        <p>Not in a backup: logins and team members, your logo, and photos of supplier bills.</p>
      </div>
    </div>
  );
}