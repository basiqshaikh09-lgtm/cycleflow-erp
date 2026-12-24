"use client";

import { useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import { isUpiId, upiLink } from "@/lib/upi";
import UpiQr from "@/components/upi-qr";

export default function UpiCard({ orgId, shopName, current, isOwner }: { orgId: string; shopName: string; current: string | null; isOwner: boolean }) {
  const [saved, setSaved] = useState(current ?? "");
  const [value, setValue] = useState(current ?? "");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const changed = value.trim().toLowerCase() !== saved;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const next = value.trim().toLowerCase();
    if (saving) return;
    if (next && !isUpiId(next)) { toast.error("Check the UPI ID. It looks like shopname@okaxis."); return; }
    setSaving(true);
    const { data, error } = await createClient().from("organizations").update({ upi_id: next || null }).eq("id", orgId).select("upi_id");
    setSaving(false);
    if (error || !data?.length) { toast.error(error ? getFriendlyErrorMessage(error) : "The UPI ID was not saved."); return; }
    setSaved(next); setValue(next); setTesting(!!next);
    toast.success(next ? "UPI ID saved. Test it with ₹1 now." : "UPI ID removed.");
  }

  return (
    <div className="bg-card border border-border rounded-lg p-5 space-y-3">
      <div>
        <h2 className="font-semibold text-sm text-foreground">UPI payments</h2>
        <p className="text-xs text-muted-foreground mt-1">Shows a QR with the amount filled in, while billing and on bills with money due. The money goes straight to this UPI ID. CycleFlow can&apos;t see payments, so always check that the money arrived.</p>
      </div>
      {!isOwner ? (
        <p className="text-xs text-foreground">{saved ? `UPI ID: ${saved}` : "No UPI ID saved."} <span className="text-muted-foreground">Only the owner can change it.</span></p>
      ) : (
        <form onSubmit={save} className="space-y-2">
          <label className="block text-xs text-foreground">Shop&apos;s UPI ID
            <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="shopname@okaxis" autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} maxLength={160} className="mt-1 w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          </label>
          <p className="text-[11px] text-muted-foreground">Use your business (merchant) UPI ID if you have one. Some UPI apps may refuse a filled-in payment to a personal ID.</p>
          <button type="submit" disabled={saving || !changed} className="bg-brand text-brand-foreground rounded-md px-3 py-1.5 text-xs font-medium disabled:opacity-50">{saving ? "Saving..." : "Save UPI ID"}</button>
        </form>
      )}
      {isOwner && saved && !changed && (testing ? (
        <div className="border border-border rounded-md p-3 text-center space-y-1">
          <div className="flex justify-center"><UpiQr link={upiLink({ upiId: saved, shopName, amount: 1, note: "Test" })} label="Test QR for 1 rupee" /></div>
          <p className="text-xs font-medium text-foreground">Scan with another phone and pay ₹1</p>
          <p className="text-[11px] text-muted-foreground">Check that the name shown is yours, and that ₹1 reaches your bank account.</p>
        </div>
      ) : (
        <button type="button" onClick={() => setTesting(true)} className="text-xs text-brand">Test with ₹1</button>
      ))}
    </div>
  );
}
