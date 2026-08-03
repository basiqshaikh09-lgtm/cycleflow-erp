"use client";

import { useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { generateTallySalesXML } from "@/lib/tally-export";
import { getMyActiveOrgId } from "@/lib/get-active-org-client";

export default function TallyExportPage() {
  const supabase = createClient();
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleExport() {
    if (!fromDate || !toDate) { toast.error("Select both dates."); return; }
    setLoading(true);

    const orgId = await getMyActiveOrgId(supabase);
    if (!orgId) {
      toast.error("No organization found.");
      setLoading(false);
      return;
    }

    const { data: org } = await supabase.from("organizations").select("name").eq("id", orgId).maybeSingle();

    const { data: invoices } = await supabase
      .from("sales_invoices")
      .select("*, customers(name)")
      .eq("organization_id", orgId)
      .eq("type", "invoice")
      .gte("created_at", fromDate)
      .lte("created_at", toDate + "T23:59:59");

    if (!invoices || invoices.length === 0) { toast.error("No invoices found in that date range."); setLoading(false); return; }

    const tallyInvoices = invoices.map((inv: any) => ({
      invoiceNumber: inv.invoice_number,
      date: new Date(inv.created_at).toISOString().slice(0, 10).replace(/-/g, ""),
      partyName: inv.customers?.name ?? "Cash Sale",
      amount: Number(inv.total),
      narration: `Sales invoice ${inv.invoice_number}`,
    }));

    const xml = generateTallySalesXML(org?.name ?? "CycleFlow ERP", tallyInvoices);
    const blob = new Blob([xml], { type: "application/xml" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tally-sales-export-${fromDate}-to-${toDate}.xml`;
    link.click();
    URL.revokeObjectURL(url);

    setLoading(false);
    toast.success(`Exported ${invoices.length} invoices.`);
  }

  return (
    <div className="max-w-xl space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Export to Tally</h1>
        <p className="text-muted-foreground text-xs">Generate a Tally-compatible XML file for a date range. Import via Gateway of Tally → Import Data.</p>
      </div>

      <div className="bg-card border border-border rounded-lg p-5 space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-xs font-medium block mb-1 text-foreground">From Date</label>
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1 text-foreground">To Date</label>
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-full border border-border bg-background text-foreground rounded-md p-2 text-xs" />
          </div>
        </div>
        <button onClick={handleExport} disabled={loading} className="w-full bg-brand text-brand-foreground rounded-md p-2 text-xs font-medium">
          {loading ? "Generating..." : "Export XML"}
        </button>
      </div>
    </div>
  );
}