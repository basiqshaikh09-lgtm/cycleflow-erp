"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Download } from "lucide-react";

export default function DownloadBackupButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleClick() {
    if (loading) return;
    setLoading(true);
    try {
      const res = await fetch("/api/backup/download");

      if (!res.ok) {
        let message = "Backup failed. Please try again.";
        try {
          const body = await res.json();
          if (body?.error) message = body.error;
        } catch {
          // keep the default message
        }
        toast.error(message);
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match = /filename="([^"]+)"/.exec(disposition);

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = match?.[1] ?? "CycleFlow-backup.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      toast.success("Backup downloaded.");
      router.refresh();
    } catch {
      toast.error("Backup failed. Check your internet connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={loading}
      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-brand text-brand-foreground rounded-md px-4 py-2.5 text-sm font-medium disabled:opacity-60"
    >
      <Download size={16} />
      {loading ? "Preparing your backup..." : "Download Backup"}
    </button>
  );
}