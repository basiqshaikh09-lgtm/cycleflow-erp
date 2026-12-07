"use client";

import { useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

export default function AutoBackupToggle({ orgId, initial }: { orgId: string; initial: boolean }) {
  const supabase = createClient();
  const [enabled, setEnabled] = useState(initial);
  const [saving, setSaving] = useState(false);

  async function toggle() {
    if (saving) return;
    const next = !enabled;
    setEnabled(next);
    setSaving(true);

    const { error } = await supabase
      .from("organizations")
      .update({ auto_backup_enabled: next })
      .eq("id", orgId);

    setSaving(false);

    if (error) {
      setEnabled(!next);
      toast.error("Couldn't change this setting.");
      return;
    }
    toast.success(next ? "Automatic daily backup is on." : "Automatic daily backup is off.");
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label="Automatic daily backup"
      onClick={toggle}
      disabled={saving}
      className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition ${enabled ? "bg-brand" : "bg-muted-foreground/30"}`}
    >
      <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${enabled ? "translate-x-5" : "translate-x-0.5"}`} />
    </button>
  );
}