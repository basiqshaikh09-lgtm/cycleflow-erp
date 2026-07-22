"use client";

import { useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { generateTallySalesXML } from "@/lib/tally-export";

export default function TallyExportPage() {
  const supabase = createClient();
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleExport() {
    if (!fromDate || !toDate) {
      toast.error("Select both dates.");
      return;
    }

    setLoading(true);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      toast.error("Please login first.");
      setLoading(false);
      return;
    }

    const { data: org } = await supabase.from("organizations").select("id, name").eq("owner_id", user.id).maybeSingle();
    if (!org) {
      toast.error("No organization found.");
      setLoading(false);
      return;
    }

    const { data: invoices } = await supabase
      .from("sales_invoices")
      .select("*, customers(name)")
      .eq("organization_id", org.id)
      .eq("type", "invoice")
      .gte("created_at", fromDate)
      .lte("created_at", toDate + "T23:59:59");

    if (!invoices || invoices.length === 0) {
      toast.error("No invoices found in that date range.");
      setLoading(false);
      return;
    }

    const tallyInvoices = invoices.map((inv: any) => ({
      invoiceNumber: inv.invoice_number,
      date: new Date(inv.created_at).toISOString().slice(0, 10).replace(/-/g, ""),
      partyName: inv.customers?.name ?? "Cash Sale",
      amount: Number(inv.total),
      narration: `Sales invoice ${inv.invoice_number}`,
    }));

    const xml = generateTallySalesXML(org.name, tallyInvoices);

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
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Export to Tally</h1>
        <p className="text-slate-500">
          Generate a Tally-compatible XML file of your sales for a date range. Your
          accountant can import this directly into Tally via Gateway of Tally → Import Data.
        </p>
      </div>

      <div className="bg-white rounded-2xl border p-8 space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium block mb-1">From Date</label>
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-full border rounded-lg p-3" />
          </div>
          <div>
            <label className="text-sm font-medium block mb-1">To Date</label>
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-full border rounded-lg p-3" />
          </div>
        </div>

        <button onClick={handleExport} disabled={loading} className="w-full bg-black text-white rounded-lg p-3 font-medium">
          {loading ? "Generating..." : "Export XML"}
        </button>
      </div>
    </div>
  );
}