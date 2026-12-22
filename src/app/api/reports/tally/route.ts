import ExcelJS from "exceljs";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentOrg } from "@/lib/get-current-org";
import { safeFileName } from "@/lib/backup-format";
import { exportLimiter } from "@/lib/rate-limit";
import { buildTally, parseRange } from "@/lib/tally-export";
import { loadTallyData } from "@/lib/tally-data";
import { readableLineRows, readableVoucherRows } from "@/lib/tally-readable";
import { XLSX_MIME } from "@/lib/backup";

export const runtime = "nodejs";
export const maxDuration = 60;

const FINANCIAL_ROLES = ["owner", "admin", "manager", "accountant"];

export async function GET(request: NextRequest) {
  const { supabase, org, role } = await getCurrentOrg();

  if (typeof role !== "string" || !FINANCIAL_ROLES.includes(role)) {
    return NextResponse.json({ error: "Only owners, admins, managers and accountants can export to Tally." }, { status: 403 });
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  }

  const { success } = await exportLimiter.limit(user.id);
  if (!success) {
    return NextResponse.json({ error: "Too many exports just now. Please try again in a while." }, { status: 429 });
  }

  const params = request.nextUrl.searchParams;
  const part = params.get("part");
  if (part !== "ledgers" && part !== "vouchers" && part !== "excel") {
    return NextResponse.json({ error: "Choose ledgers, vouchers or excel." }, { status: 400 });
  }
  const range = parseRange(params.get("from"), params.get("to"));
  if (!range) {
    return NextResponse.json({ error: "Please choose a valid period of up to about a year." }, { status: 400 });
  }

  try {
    const data = await loadTallyData(supabase, org.id, range.from, range.to);
    const built = buildTally(data);

    if (part === "excel") {
      // A readable copy of exactly what the two Tally files contain, for checking before import.
      const wb = new ExcelJS.Workbook();
      wb.creator = "CycleFlow ERP";
      const head = (ws: ExcelJS.Worksheet, title: string) => {
        ws.addRow([`${org.name ?? "Shop"}: ${title}, ${range.from} to ${range.to}`]).font = { bold: true, size: 13 };
        ws.addRow(["Same entries as the Tally files. For checking only: import the two XML files into Tally, not this file."]).font = { italic: true, color: { argb: "FF6B7280" } };
        ws.addRow([]);
      };
      const header = (ws: ExcelJS.Worksheet, cols: string[]) => {
        const r = ws.addRow(cols);
        r.font = { bold: true };
        r.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE5E7EB" } }; });
        ws.views = [{ state: "frozen", ySplit: r.number }];
        return r.number;
      };

      const v = wb.addWorksheet("Vouchers");
      head(v, "Tally vouchers");
      header(v, ["Date", "Type", "Number", "Party / account", "Amount", "Debit", "Credit", "Bill reference", "Narration"]);
      for (const r of readableVoucherRows(built)) v.addRow([r.date, r.type, r.number, r.party, r.amount, r.debit, r.credit, r.bill, r.narration]);
      [12, 12, 20, 24, 14, 34, 52, 26, 40].forEach((w, i) => { v.getColumn(i + 1).width = w; });
      v.getColumn(5).numFmt = "#,##0.00";
      [6, 7].forEach((c) => { v.getColumn(c).alignment = { wrapText: true, vertical: "top" }; });

      const l = wb.addWorksheet("Ledger lines");
      head(l, "every ledger line");
      const first = header(l, ["Date", "Type", "Number", "Ledger", "Debit", "Credit", "Bill reference"]) + 1;
      const lines = readableLineRows(built);
      for (const r of lines) l.addRow([r.date, r.type, r.number, r.ledger, r.debit, r.credit, r.bill]);
      if (lines.length > 0) {
        const last = first + lines.length - 1;
        const t = l.addRow(["TOTAL", "", "", "Debit and Credit must be equal", { formula: `SUM(E${first}:E${last})` }, { formula: `SUM(F${first}:F${last})` }]);
        t.font = { bold: true };
      }
      [12, 12, 20, 30, 14, 14, 26].forEach((w, i) => { l.getColumn(i + 1).width = w; });
      [5, 6].forEach((c) => { l.getColumn(c).numFmt = "#,##0.00"; });

      const w = wb.addWorksheet("Left out");
      head(w, "items left out of the Tally files");
      header(w, ["Reason"]);
      if (built.warnings.length === 0) w.addRow(["Nothing was left out."]);
      for (const msg of built.warnings) w.addRow([msg]);
      w.getColumn(1).width = 110;

      const buffer = await wb.xlsx.writeBuffer();
      return new NextResponse(Buffer.from(buffer), {
        status: 200,
        headers: {
          "Content-Type": XLSX_MIME,
          "Content-Disposition": `attachment; filename="CycleFlow-${safeFileName(org.name)}-tally-check-${range.from}-to-${range.to}.xlsx"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const xml = part === "ledgers" ? built.ledgersXml : built.vouchersXml;
    return new NextResponse(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Content-Disposition": `attachment; filename="CycleFlow-${safeFileName(org.name)}-${part}-${range.from}-to-${range.to}.xml"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Tally export failed:", err);
    return NextResponse.json({ error: "Export failed. Please try again." }, { status: 500 });
  }
}
