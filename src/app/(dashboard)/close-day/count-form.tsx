"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getFriendlyErrorMessage } from "@/lib/friendly-error";
import { NOTES, VERDICT_COLOR, drawerTotal, formatCash, noteCount, verdict } from "@/lib/cash-count";
import Breakdown from "./breakdown";
import ReasonBox from "./reason-box";

interface Result { id: string; counted: number; opening: number | null; expected: number | null; difference: number | null; parts: unknown; late: number }

export default function CountForm({ orgId }: { orgId: string }) {
  const router = useRouter();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [coins, setCoins] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [replaces, setReplaces] = useState<string | null>(null);
  // pressing Save twice (or a slow network retry) saves only one count
  const [key, setKey] = useState(() => crypto.randomUUID());

  const total = drawerTotal(notes, coins);
  const empty = coins.trim() === "" && NOTES.every((n) => (notes[n] ?? "").trim() === "");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy || empty || total === null) return;
    setBusy(true);
    const { data, error } = await createClient().rpc("save_cash_count", {
      p_organization_id: orgId,
      p_notes: Object.fromEntries(NOTES.map((n) => [n, noteCount(notes[n] ?? "") ?? 0])),
      p_coins: Number(coins.trim() || 0),
      p_replaces: replaces,
      p_idempotency_key: key,
    });
    setBusy(false);
    if (error || !data) { toast.error(getFriendlyErrorMessage(error)); return; }
    setResult(data as Result);
    setKey(crypto.randomUUID());
    router.refresh();
  }

  function again() {
    setReplaces(result!.id);
    setResult(null);
  }

  if (result) {
    const v = verdict(result.difference);
    return (
      <section className="bg-card border border-border rounded-lg p-4 space-y-3" aria-live="polite">
        <div>
          <p className="text-xs text-muted-foreground">You counted {formatCash(result.counted)}</p>
          <p className={`text-2xl font-bold ${VERDICT_COLOR[v.kind]}`}>{v.text}</p>
          {v.kind === "start" && <p className="text-xs text-muted-foreground mt-1">Saved. The next count will be compared with this one.</p>}
        </div>
        {result.expected !== null && <Breakdown opening={Number(result.opening)} expected={Number(result.expected)} parts={result.parts} late={Number(result.late)} />}
        {(v.kind === "short" || v.kind === "extra") && <ReasonBox countId={result.id} />}
        <button type="button" onClick={again} className="w-full border border-border rounded-md p-2 text-sm font-medium text-foreground">Count again</button>
        <p className="text-[11px] text-muted-foreground">Counted wrong? Count again. The owner sees every count.</p>
      </section>
    );
  }

  const input = "w-20 border border-border bg-background text-foreground rounded-md p-2 text-sm text-right";
  return (
    <form onSubmit={save} className="bg-card border border-border rounded-lg p-4 space-y-3">
      <div>
        <h2 className="text-sm font-semibold text-foreground">2. {replaces ? "Count the cash again" : "Count the cash"}</h2>
        <p className="text-xs text-muted-foreground">Type how many notes of each kind are in the drawer.</p>
      </div>
      <div className="space-y-1.5">
        {NOTES.map((n) => {
          const c = noteCount(notes[n] ?? "");
          return (
            <label key={n} className="flex items-center gap-3 text-sm text-foreground">
              <span className="w-20">₹{n} ×</span>
              <input value={notes[n] ?? ""} onChange={(e) => setNotes({ ...notes, [n]: e.target.value })} inputMode="numeric" autoComplete="off" placeholder="0" aria-label={`Number of ₹${n} notes`} className={input} />
              <span className={`flex-1 text-right ${c === null ? "text-red-600 text-xs" : "text-muted-foreground"}`}>{c === null ? "Whole numbers only" : formatCash(n * c)}</span>
            </label>
          );
        })}
        <label className="flex items-center gap-3 text-sm text-foreground">
          <span className="flex-1">Coins and anything else (total ₹)</span>
          <input value={coins} onChange={(e) => setCoins(e.target.value)} inputMode="decimal" autoComplete="off" placeholder="0" className="w-28 border border-border bg-background text-foreground rounded-md p-2 text-sm text-right" />
        </label>
      </div>
      <div className="flex items-center justify-between border-t border-border pt-3">
        <span className="text-sm font-semibold text-foreground">Total counted</span>
        <span className="text-lg font-bold text-foreground">{total === null ? "Check the numbers" : formatCash(total)}</span>
      </div>
      <button type="submit" disabled={busy || empty || total === null} className="w-full bg-brand text-brand-foreground rounded-md p-2.5 text-sm font-medium disabled:opacity-50">{busy ? "Saving..." : "Save count"}</button>
      <p className="text-[11px] text-muted-foreground">After you save, you see how much should have been there.</p>
    </form>
  );
}
