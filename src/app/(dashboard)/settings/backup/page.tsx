"use client";

import { useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

const TABLES = [
  "products", "customers", "suppliers", "sales_invoices", "sales_invoice_items",
  "purchase_invoices", "purchase_invoice_items", "repair_tickets", "repair_parts",
  "employees", "expenses", "warehouses", "stock_ledger", "credit_notes",
];

export default function BackupPage() {
  const supabase = createClient();
  const [loading, setLoading] = useState(false);

  async function handleExport() {
    setLoading(true);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { toast.error("Please login first."); setLoading(false); return; }

    const { data: org } = await supabase.from("organizations").select("id").eq("owner_id", user.id).maybeSingle();
    if (!org) { toast.error("No organization found."); setLoading(false); return; }

    const backup: Record<string, any> = { exported_at: new Date().toISOString(), organization_id: org.id };

    for (const table of TABLES) {
      const { data } = await supabase.from(table).select("*").eq("organization_id", org.id);
      backup[table] = data ?? [];
    }

    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `cycleflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);

    setLoading(false);
    toast.success("Backup downloaded.");
  }

  return (
    <div className="max-w-xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Data Backup</h1>
        <p className="text-muted-foreground text-xs">
          Download a full copy of your business data. Recommended: run this every few days during beta.
        </p>
      </div>

      <div className="bg-card border border-border rounded-lg p-5 space-y-3">
        <p className="text-xs text-muted-foreground">
          This exports all products, customers, suppliers, invoices, repairs, and more as a single JSON file to your computer.
        </p>
        <button onClick={handleExport} disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Exporting..." : "Download Full Backup"}
        </button>
      </div>
    </div>
  );
}