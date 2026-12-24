"use client";

import type { SupabaseClient } from "@supabase/supabase-js";

// Old bills keep the details they were made with. Tick this only to correct a mistake on them.
export function CorrectOldBills({ what }: { what: string }) {
  return (
    <label className="flex items-start gap-2 rounded-md border border-border p-2.5 text-xs text-foreground">
      <input type="checkbox" name="correct_old_bills" className="mt-0.5" />
      <span>
        Also correct {what} on bills already made
        <span className="block text-[11px] text-muted-foreground">Only to fix a mistake. Locked months are never changed.</span>
      </span>
    </label>
  );
}

// Returns the extra words for the "saved" message. Throws if the correction failed.
export async function correctOldBills(supabase: SupabaseClient, form: FormData, kind: "customer" | "supplier" | "product", id: string): Promise<string> {
  if (form.get("correct_old_bills") !== "on") return "";
  const { data, error } = await supabase.rpc("apply_details_to_bills", { p_kind: kind, p_id: id });
  if (error) throw error;
  const n = Number(data ?? 0);
  const word = kind === "product" ? "bill line" : "bill";
  return n === 0 ? " No old bills needed correcting." : ` ${n} old ${word}${n === 1 ? "" : "s"} corrected.`;
}
