"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { isAutoDownloadOn, lastSavedBackup, markBackupSaved, saveBackupFile } from "@/lib/auto-download";

const CHECK_EVERY_MS = 60 * 60 * 1000;

// Runs quietly while CycleFlow is open. If this computer is set to keep backups, each new
// nightly backup is saved once to the download folder. Shown only to owners and admins
// (the database and the download address check that again).
export default function AutoBackupDownload({ orgId, orgName }: { orgId: string; orgName: string }) {
  useEffect(() => {
    let busy = false;

    async function check() {
      if (busy || !isAutoDownloadOn(orgId)) return;
      busy = true;
      try {
        const { data: file } = await createClient()
          .from("backup_files")
          .select("id, file_name")
          .eq("organization_id", orgId)
          .eq("kind", "auto")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (!file || lastSavedBackup(orgId) === file.id) return;
        const shop = orgName.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "Shop";
        await saveBackupFile(file.id, file.file_name.replace("CycleFlow-", `CycleFlow-${shop}-`));
        markBackupSaved(orgId, file.id);
        toast.success("Last night's backup was saved to this computer.");
      } catch (err) {
        console.warn("Automatic backup download will be tried again later:", err);
      } finally {
        busy = false;
      }
    }

    const first = setTimeout(check, 5000);
    const again = setInterval(check, CHECK_EVERY_MS);
    return () => { clearTimeout(first); clearInterval(again); };
  }, [orgId, orgName]);

  return null;
}
