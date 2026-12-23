"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { isAutoDownloadOn, markBackupSaved, saveBackupFile, setAutoDownload } from "@/lib/auto-download";

export default function ThisComputerToggle({ orgId, latest }: { orgId: string; latest: { id: string; file_name: string } | null }) {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => { setOn(isAutoDownloadOn(orgId)); }, [orgId]);

  async function toggle() {
    if (busy) return;
    const next = !on;
    if (!setAutoDownload(orgId, next)) {
      toast.error("This browser doesn't allow saving the setting (private window?). Try a normal window.");
      return;
    }
    setOn(next);
    if (!next) { toast.success("Backups will no longer be saved to this computer."); return; }
    if (!latest) { toast.success("On. The first backup is saved after tonight."); return; }
    setBusy(true);
    try {
      await saveBackupFile(latest.id, latest.file_name);
      markBackupSaved(orgId, latest.id);
      toast.success("On. The latest backup was saved to this computer just now.");
    } catch {
      toast.error("It's on, but the latest backup couldn't be saved now. It will be tried again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Save each backup to this computer"
      onClick={toggle}
      disabled={busy}
      className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition ${on ? "bg-brand" : "bg-muted-foreground/30"}`}
    >
      <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${on ? "translate-x-5" : "translate-x-0.5"}`} />
    </button>
  );
}
