"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import CustomerRowActions from "./customer-row-actions";

import { getFriendlyErrorMessage } from "@/lib/friendly-error";
interface Customer {
  id: string;
  name: string;
  phone: string | null;
  membership_tier: string | null;
  loyalty_points: number;
  pending_amount: number;
}

const TIER_COLORS: Record<string, string> = {
  silver: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
  gold: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300",
  platinum: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
  diamond: "bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300",
};

const ALL_COLUMNS = [
  { key: "phone", label: "Phone" },
  { key: "tier", label: "Tier" },
  { key: "points", label: "Points" },
  { key: "pending", label: "Pending" },
];

export default function CustomersTable({
  customers,
  isAdmin,
  currentSort,
  currentDir,
}: {
  customers: Customer[];
  isAdmin: boolean;
  currentSort: string;
  currentDir: string;
}) {
  const supabase = createClient();
  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>(
    Object.fromEntries(ALL_COLUMNS.map((c) => [c.key, true]))
  );
  const [showColumnMenu, setShowColumnMenu] = useState(false);
  const [editingPhoneId, setEditingPhoneId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const closing = useRef(false);
  const [, redraw] = useState(0);

  function sortLink(column: string) {
    const nextDir = currentSort === column && currentDir === "asc" ? "desc" : "asc";
    return `/customers?sort=${column}&dir=${nextDir}`;
  }

  function sortIndicator(column: string) {
    if (currentSort !== column) return "";
    return currentDir === "asc" ? " ▲" : " ▼";
  }

  async function savePhone(customerId: string) {
    if (editingPhoneId !== customerId || closing.current) return; // Enter also leaves the box: save once
    closing.current = true;
    setTimeout(() => { closing.current = false; }, 0);
    setEditingPhoneId(null);
    const phone = editValue.trim() || null;
    const c = customers.find((x) => x.id === customerId);
    if (!c || (c.phone ?? null) === phone) return; // nothing changed
    const { error } = await supabase.from("customers").update({ phone }).eq("id", customerId);
    if (error) { toast.error(getFriendlyErrorMessage(error)); return; }
    toast.success("Phone updated.");
    c.phone = phone;
    redraw((n) => n + 1);
  }

  if (customers.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card">
        <p className="text-muted-foreground p-6 text-xs">No customers yet. Click "Add Customer" to create your first one.</p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-card">
      <div className="px-3 py-1.5 border-b border-border flex justify-end relative">
        <button onClick={() => setShowColumnMenu((v) => !v)} className="hidden sm:block text-xs border border-border rounded-md px-2.5 py-1 text-foreground">
          Columns
        </button>
        {showColumnMenu && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setShowColumnMenu(false)} />
            <div className="absolute right-3 top-9 bg-popover border border-border rounded-lg shadow-lg p-2.5 z-20 w-40">
              {ALL_COLUMNS.map((col) => (
                <label key={col.key} className="flex items-center gap-2 text-xs py-1 text-foreground">
                  <input
                    type="checkbox"
                    checked={visibleColumns[col.key]}
                    onChange={() => setVisibleColumns((prev) => ({ ...prev, [col.key]: !prev[col.key] }))}
                  />
                  {col.label}
                </label>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Desktop table */}
      <div className="hidden sm:block overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted text-left">
            <tr>
              <th className="px-3 py-2 text-foreground font-medium">
                <Link prefetch={false} href={sortLink("name")}>Name{sortIndicator("name")}</Link>
              </th>
              {visibleColumns.phone && <th className="px-3 py-2 text-foreground font-medium">Phone</th>}
              {visibleColumns.tier && <th className="px-3 py-2 text-foreground font-medium">Tier</th>}
              {visibleColumns.points && (
                <th className="px-3 py-2 text-foreground font-medium">
                  <Link prefetch={false} href={sortLink("loyalty_points")}>Points{sortIndicator("loyalty_points")}</Link>
                </th>
              )}
              {visibleColumns.pending && (
                <th className="px-3 py-2 text-foreground font-medium">
                  <Link prefetch={false} href={sortLink("pending_amount")}>Pending{sortIndicator("pending_amount")}</Link>
                </th>
              )}
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id} className="border-t border-border hover:bg-muted/50">
                <td className="px-3 py-1.5 font-medium text-foreground">{c.name}</td>
                {visibleColumns.phone && (
                  <td className="px-3 py-1.5 text-muted-foreground">
                    {editingPhoneId === c.id ? (
                      <input
                        autoFocus
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        onBlur={() => savePhone(c.id)}
                        onKeyDown={(e) => e.key === "Enter" && savePhone(c.id)}
                        className="w-28 border border-border bg-background text-foreground rounded p-1 text-xs"
                      />
                    ) : (
                      <span
                        onClick={() => { setEditingPhoneId(c.id); setEditValue(c.phone ?? ""); }}
                        className="cursor-pointer hover:bg-muted rounded px-1"
                        title="Click to edit"
                      >
                        {c.phone ?? "—"}
                      </span>
                    )}
                  </td>
                )}
                {visibleColumns.tier && (
                  <td className="px-3 py-1.5">
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium capitalize ${TIER_COLORS[c.membership_tier ?? "silver"]}`}>
                      {c.membership_tier ?? "silver"}
                    </span>
                  </td>
                )}
                {visibleColumns.points && <td className="px-3 py-1.5 text-muted-foreground">{c.loyalty_points}</td>}
                {visibleColumns.pending && (
                  <td className="px-3 py-1.5">
                    {c.pending_amount > 0 ? <span className="text-red-600 font-medium">₹{c.pending_amount}</span> : <span className="text-foreground">₹0</span>}
                  </td>
                )}
                <td className="px-3 py-1.5">
                  <CustomerRowActions customerId={c.id} customerName={c.name} canDelete={isAdmin} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile card view */}
      <div className="sm:hidden divide-y divide-border">
        {customers.map((c) => (
          <div key={c.id} className="p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-medium text-sm text-foreground">{c.name}</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium capitalize ${TIER_COLORS[c.membership_tier ?? "silver"]}`}>
                {c.membership_tier ?? "silver"}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{c.phone ?? "No phone"}</span>
              <span>{c.loyalty_points} pts</span>
            </div>
            <div className="flex items-center justify-between">
              {c.pending_amount > 0 ? (
                <span className="text-red-600 font-medium text-xs">₹{c.pending_amount} due</span>
              ) : (
                <span className="text-xs text-muted-foreground">No dues</span>
              )}
              <CustomerRowActions customerId={c.id} customerName={c.name} canDelete={isAdmin} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}