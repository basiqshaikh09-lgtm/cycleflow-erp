"use client";

import { useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

import { getFriendlyErrorMessage } from "@/lib/friendly-error";
interface Row {
  id: string;
  date: string;
  description: string;
  debit: number;
  credit: number;
  reconciled: boolean;
}

export default function ReconciliationTable({ rows: initialRows }: { rows: Row[] }) {
  const supabase = createClient();
  const [rows, setRows] = useState(initialRows);

  async function toggle(id: string, current: boolean) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, reconciled: !current } : r)));
const { error } = await supabase.rpc("toggle_reconciled", { p_line_id: id, p_reconciled: !current });
    if (error) {
      toast.error(getFriendlyErrorMessage(error));
      setRows((prev) => prev.map((r) => (r.id === id ? { ...r, reconciled: current } : r)));
    }
  }

  return (
    <div className="bg-card border border-border rounded-lg">
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted text-left">
            <tr>
              <th className="px-3 py-2 text-foreground font-medium">Matched</th>
              <th className="px-3 py-2 text-foreground font-medium">Date</th>
              <th className="px-3 py-2 text-foreground font-medium">Description</th>
              <th className="px-3 py-2 text-right text-foreground font-medium">In</th>
              <th className="px-3 py-2 text-right text-foreground font-medium">Out</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={5} className="p-4 text-muted-foreground text-center">No transactions yet.</td></tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className={`border-t border-border ${r.reconciled ? "bg-green-50 dark:bg-green-950/30" : ""}`}>
                  <td className="px-3 py-1.5"><input type="checkbox" checked={r.reconciled} onChange={() => toggle(r.id, r.reconciled)} /></td>
                  <td className="px-3 py-1.5 text-muted-foreground">{new Date(r.date).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                  <td className="px-3 py-1.5 text-foreground">{r.description}</td>
                  <td className="px-3 py-1.5 text-right text-foreground">{r.debit > 0 ? `₹${r.debit.toFixed(0)}` : "—"}</td>
                  <td className="px-3 py-1.5 text-right text-foreground">{r.credit > 0 ? `₹${r.credit.toFixed(0)}` : "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}