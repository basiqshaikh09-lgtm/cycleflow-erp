"use client";

import { useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import { parseBackup, runRestore, type ParsedBackup, type RestoreResult } from "@/lib/restore";

const MAX_MB = 50;
const SHOW = ["Products", "Customers", "Suppliers", "Sales", "Purchases", "Repairs", "Expenses", "Employees", "Journal Entries"];

export default function RestoreForm({ orgId, orgName, empty }: { orgId: string; orgName: string; empty: boolean }) {
  const [backup, setBackup] = useState<ParsedBackup | null>(null);
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<RestoreResult | null>(null);
  const [agreed, setAgreed] = useState(false);

  async function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_MB * 1024 * 1024) { toast.error(`The file is over ${MAX_MB} MB. Please contact support.`); return; }
    setReading(true); setBackup(null); setAgreed(false);
    try {
      setBackup(await parseBackup(await file.arrayBuffer()));
    } catch (err: any) {
      toast.error(err?.message?.includes("not a CycleFlow backup") ? err.message : "Could not read this file. Choose the .xlsx backup you downloaded from CycleFlow.");
    } finally {
      setReading(false);
    }
  }

  async function restore() {
    if (!backup || progress !== null) return;
    setProgress(1);
    try {
      setResult(await runRestore(createClient(), orgId, backup, setProgress));
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage(err), { duration: 15000 });
    } finally {
      setProgress(null);
    }
  }

  const count = (sheet: string) => backup?.tables.find((t) => t.sheet === sheet)?.rows.length ?? 0;

  if (result) {
    const n = Object.values(result.counts).reduce((s, c) => s + c, 0);
    return (
      <div className="rounded-md border border-green-600/40 p-3 text-xs space-y-2">
        <p className="font-semibold text-foreground">Restore finished: {n.toLocaleString("en-IN")} records loaded.</p>
        <p className={Math.abs(result.books_difference) < 0.01 ? "text-muted-foreground" : "text-amber-600"}>
          {Math.abs(result.books_difference) < 0.01 ? "The accounts balance." : `The accounts are off by ₹${result.books_difference}, the same as in the backup. Check the Trial Balance.`}
        </p>
        <p className="text-muted-foreground">Now add your team again on the Team page, and upload your logo in Settings. They are not part of a backup.</p>
        <a href="/dashboard" className="inline-block bg-brand text-brand-foreground rounded-md px-3 py-1.5 font-medium">Open the dashboard</a>
      </div>
    );
  }

  if (!empty) {
    return (
      <div className="rounded-md bg-muted p-3 text-xs text-muted-foreground space-y-1.5">
        <p><b className="text-foreground">{orgName}</b> already has records, so a backup can&apos;t be loaded here. This protects your data from being mixed up or overwritten.</p>
        <p>To restore: press the shop name at the top of the menu, create a new shop, open it, then come back to this page.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 text-xs">
      <label className="block border border-dashed border-border rounded-md p-3 text-center text-muted-foreground cursor-pointer hover:text-foreground hover:border-foreground">
        {reading ? "Reading the file..." : backup ? "Choose a different file" : "Choose your backup file (.xlsx)"}
        <input type="file" accept=".xlsx" onChange={choose} disabled={reading || progress !== null} className="hidden" />
      </label>

      {backup && (
        <div className="space-y-3">
          <div className="rounded-md border border-border p-3 space-y-2">
            <p className="text-foreground"><b>{backup.shopName}</b>, backup made {backup.createdAt}</p>
            <div className="grid grid-cols-3 gap-2">
              {SHOW.map((s) => <div key={s} className="rounded bg-muted p-1.5"><p className="font-semibold text-foreground">{count(s).toLocaleString("en-IN")}</p><p className="text-[11px] text-muted-foreground">{s === "Journal Entries" ? "Accounting entries" : s}</p></div>)}
            </div>
            {backup.missingFromBackup.length > 0 && <p className="text-amber-600">This backup says it could not include: {backup.missingFromBackup.join(", ")}. Try another day&apos;s backup if you have one.</p>}
          </div>
          <label className="flex items-start gap-2 text-foreground">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5" disabled={progress !== null} />
            <span>Load this into <b>{orgName}</b>. Its name, address and GST number will change to the ones in the backup.</span>
          </label>
          <button type="button" onClick={restore} disabled={!agreed || progress !== null} className="w-full bg-brand text-brand-foreground rounded-md p-2.5 text-sm font-medium disabled:opacity-60">
            {progress === null ? "Restore" : progress >= 90 ? "Putting everything in place..." : `Sending ${progress}%`}
          </button>
          {progress !== null && <p className="text-muted-foreground">Keep this page open. If anything goes wrong, nothing is loaded and you can try again.</p>}
        </div>
      )}
    </div>
  );
}
