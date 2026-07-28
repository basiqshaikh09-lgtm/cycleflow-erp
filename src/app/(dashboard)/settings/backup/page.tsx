"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

const TABLES = [
  { key: "products", label: "Products" },
  { key: "customers", label: "Customers" },
  { key: "suppliers", label: "Suppliers" },
  { key: "sales_invoices", label: "Sales Invoices" },
  { key: "purchase_invoices", label: "Purchase Invoices" },
  { key: "repair_tickets", label: "Repair Tickets" },
  { key: "employees", label: "Employees" },
  { key: "expenses", label: "Expenses" },
  { key: "warehouses", label: "Warehouses" },
  { key: "stock_ledger", label: "Stock History" },
];

export default function BackupPage() {
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const [lastBackup, setLastBackup] = useState<string | null>(null);

  useEffect(() => {
    async function loadLastBackup() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: org } = await supabase.from("organizations").select("last_backup_at").eq("owner_id", user.id).maybeSingle();
      setLastBackup(org?.last_backup_at ?? null);
    }
    loadLastBackup();
  }, []);

  async function handleExport() {
    setLoading(true);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { toast.error("Please login first."); setLoading(false); return; }

    const { data: org } = await supabase.from("organizations").select("id").eq("owner_id", user.id).maybeSingle();
    if (!org) { toast.error("No organization found."); setLoading(false); return; }

    const backup: Record<string, any> = { exported_at: new Date().toISOString(), organization_id: org.id };

    for (const table of TABLES) {
      const { data } = await supabase.from(table.key).select("*").eq("organization_id", org.id);
      backup[table.key] = data ?? [];
    }

    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `cycleflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);

    const now = new Date().toISOString();
    await supabase.from("organizations").update({ last_backup_at: now }).eq("id", org.id);
    setLastBackup(now);

    setLoading(false);
    toast.success("Backup downloaded.");
  }

  return (
    <div className="max-w-xl space-y-4">
      <div>
        <Link href="/settings" className="text-xs text-brand">← Back to Settings</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">Data Backup</h1>
        <p className="text-muted-foreground text-xs">
          Since you're on Supabase's free tier during beta, there's no automatic backup — this gives you a manual safety net.
        </p>
      </div>

      <div className="bg-card border border-border rounded-lg p-5 space-y-4">
        <div>
          <p className="text-xs text-foreground font-medium mb-2">This will download a single file containing:</p>
          <div className="grid grid-cols-2 gap-1.5">
            {TABLES.map((t) => (
              <div key={t.key} className="text-xs text-muted-foreground flex items-center gap-1.5">
                <span className="w-1 h-1 rounded-full bg-muted-foreground" /> {t.label}
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-border pt-3">
          {lastBackup ? (
            <p className="text-xs text-muted-foreground mb-3">Last downloaded: {new Date(lastBackup).toLocaleString()}</p>
          ) : (
            <p className="text-xs text-amber-600 mb-3">No backup downloaded yet.</p>
          )}
          <button onClick={handleExport} disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2.5 text-sm font-medium">
            {loading ? "Preparing backup..." : "Download Full Backup Now"}
          </button>
        </div>

        <p className="text-[11px] text-muted-foreground border-t border-border pt-3">
          This downloads to your computer as a file — nothing is automatic. Set yourself a reminder to do this every 2-3 days while on the free tier.
        </p>
      </div>
    </div>
  );
}