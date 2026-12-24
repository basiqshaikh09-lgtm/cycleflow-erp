import ExcelJS from "exceljs";
import { withSavedDetails } from "@/lib/bill-details";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentOrg } from "@/lib/get-current-org";
import { safeFileName } from "@/lib/backup-format";
import { XLSX_MIME } from "@/lib/backup";
import { exportLimiter } from "@/lib/rate-limit";
import { fetchAll } from "@/lib/fetch-all";
import { roundMoney, splitGst } from "@/lib/money";

export const runtime = "nodejs";
export const maxDuration = 60;

// Sales register for the accountant. The shop is taken from the logged-in user's session,
// never from the request, and rows are read with the user's own login so RLS still applies.
const EXPORT_ROLES = ["owner", "admin", "manager"];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function text(message: string, status: number) {
  return new NextResponse(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

function norm(value: unknown): string {
  return (value ?? "").toString().trim().toLowerCase();
}

function istDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" }).replace(/\//g, "-");
}

export async function GET(request: NextRequest) {
  const { supabase, org, role, user } = await getCurrentOrg();

  if (!EXPORT_ROLES.includes(role)) {
    return text("Only owners, admins and managers can export sales.", 403);
  }

  const { success } = await exportLimiter.limit(user.id);
  if (!success) return text("Too many exports just now. Please try again in a while.", 429);

  const params = request.nextUrl.searchParams;
  const q = (params.get("q") ?? "").replace(/[,()%*\\]/g, " ").trim().slice(0, 80);
  const status = params.get("status");
  const from = params.get("from");
  const to = params.get("to");
  if ((from && !DATE_RE.test(from)) || (to && !DATE_RE.test(to))) {
    return text("Please choose valid dates.", 400);
  }

  try {
    const rows = await fetchAll<any>((start, end) => {
      let query = supabase
        .from("sales_invoices")
        .select("*, customers(name, phone, gst, state)")
        .eq("organization_id", org.id)
        .eq("type", "invoice");
      if (q) query = query.ilike("invoice_number", `%${q}%`);
      if (status === "due") query = query.gt("amount_due", 0);
      if (status === "paid") query = query.eq("amount_due", 0);
      if (from) query = query.gte("created_at", `${from}T00:00:00+05:30`);
      if (to) query = query.lte("created_at", `${to}T23:59:59.999+05:30`);
      return query.order("created_at", { ascending: true }).order("id", { ascending: true }).range(start, end);
    });

    const shopState = norm(org.state);
    const wb = new ExcelJS.Workbook();
    wb.creator = "CycleFlow ERP";
    const ws = wb.addWorksheet("Sales");

    const period = from || to ? `${from ? istDate(`${from}T12:00:00+05:30`) : "start"} to ${to ? istDate(`${to}T12:00:00+05:30`) : "today"}` : "All dates";
    ws.addRow([`${org.name ?? "Shop"}: Sales register`]).font = { bold: true, size: 13 };
    ws.addRow([`Period: ${period}${org.gst_number ? `   ·   GSTIN: ${org.gst_number}` : ""}`]);
    ws.addRow([]);

    const headers = [
      "Invoice No", "Date", "Customer", "Phone", "Customer GSTIN", "Customer State", "B2B / B2C", "Supply",
      "Taxable Value", "CGST", "SGST", "IGST", "Total GST", "Round Off", "Invoice Total", "Paid", "Due",
    ];
    const headerRow = ws.addRow(headers);
    headerRow.font = { bold: true };
    headerRow.eachCell((c) => {
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE5E7EB" } };
      c.border = { bottom: { style: "thin" } };
    });
    const firstDataRow = headerRow.number + 1;

    for (const row of rows) {
      const inv = withSavedDetails(row);
      const tax = roundMoney(Number(inv.tax ?? 0));
      const taxable = inv.taxable_value != null
        ? roundMoney(Number(inv.taxable_value))
        : roundMoney(Number(inv.subtotal ?? 0) - Number(inv.discount ?? 0));
      // Use the flag saved on the invoice; older invoices without it fall back to comparing states.
      const inter = typeof inv.is_inter_state === "boolean"
        ? inv.is_inter_state
        : !!shopState && !!norm(inv.customers?.state) && norm(inv.customers?.state) !== shopState;
      const split = inter ? { cgst: 0, sgst: 0 } : splitGst(tax);
      const gstin = (inv.customers?.gst ?? "").toString().trim();
      ws.addRow([
        inv.invoice_number,
        istDate(inv.created_at),
        inv.customers?.name ?? "Walk-in",
        inv.customers?.phone ?? "",
        gstin,
        inv.customers?.state ?? "",
        gstin ? "B2B" : "B2C",
        inter ? "Other state (IGST)" : "Same state",
        taxable,
        split.cgst,
        split.sgst,
        inter ? tax : 0,
        tax,
        roundMoney(Number(inv.round_off ?? 0)),
        roundMoney(Number(inv.total ?? 0)),
        roundMoney(Number(inv.amount_paid ?? 0)),
        roundMoney(Number(inv.amount_due ?? 0)),
      ]);
    }

    const lastDataRow = ws.lastRow?.number ?? firstDataRow - 1;
    if (rows.length > 0) {
      const totals = ws.addRow(["TOTAL", `${rows.length} invoices`]);
      totals.font = { bold: true };
      for (let col = 9; col <= 17; col++) {
        const letter = ws.getColumn(col).letter;
        totals.getCell(col).value = { formula: `SUM(${letter}${firstDataRow}:${letter}${lastDataRow})` };
      }
      totals.eachCell((c) => { c.border = { top: { style: "thin" } }; });
    } else {
      ws.addRow(["No sales found for these filters."]);
    }

    const widths = [18, 12, 24, 14, 18, 16, 10, 18, 14, 11, 11, 11, 12, 10, 14, 12, 12];
    widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    for (let col = 9; col <= 17; col++) ws.getColumn(col).numFmt = "#,##0.00";
    ws.views = [{ state: "frozen", ySplit: headerRow.number }];
    ws.addRow([]);
    ws.addRow(["Sales returns (credit notes) are not included here. GST is split from the saved invoice tax."]).font = { italic: true, color: { argb: "FF6B7280" } };

    const buffer = await wb.xlsx.writeBuffer();
    const stamp = from || to ? `${from ?? "start"}-to-${to ?? "today"}` : "all";
    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        "Content-Type": XLSX_MIME,
        "Content-Disposition": `attachment; filename="CycleFlow-${safeFileName(org.name)}-sales-${stamp}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Sales export failed:", err);
    return text("Export failed. Please try again.", 500);
  }
}
