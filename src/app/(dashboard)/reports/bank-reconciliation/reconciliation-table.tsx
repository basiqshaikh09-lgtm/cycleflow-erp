"use client";

import { useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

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

    const { error } = await supabase
      .from("journal_entry_lines")
      .update({ reconciled: !current })
      .eq("id", id);

    if (error) {
      toast.error(error.message);
      setRows((prev) => prev.map((r) => (r.id === id ? { ...r, reconciled: current } : r)));
    }
  }

  return (
    <div className="bg-white rounded-2xl border">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left">
            <tr>
              <th className="p-3 whitespace-nowrap">Matched</th>
              <th className="p-3 whitespace-nowrap">Date</th>
              <th className="p-3 whitespace-nowrap">Description</th>
              <th className="p-3 text-right whitespace-nowrap">In</th>
              <th className="p-3 text-right whitespace-nowrap">Out</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={5} className="p-6 text-slate-500 text-center">No transactions yet.</td></tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className={`border-t ${r.reconciled ? "bg-green-50" : ""}`}>
                  <td className="p-3">
                    <input type="checkbox" checked={r.reconciled} onChange={() => toggle(r.id, r.reconciled)} />
                  </td>
                  <td className="p-3 whitespace-nowrap">{new Date(r.date).toLocaleDateString()}</td>
                  <td className="p-3 whitespace-nowrap">{r.description}</td>
                  <td className="p-3 text-right whitespace-nowrap">{r.debit > 0 ? `₹${r.debit.toFixed(2)}` : "—"}</td>
                  <td className="p-3 text-right whitespace-nowrap">{r.credit > 0 ? `₹${r.credit.toFixed(2)}` : "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}