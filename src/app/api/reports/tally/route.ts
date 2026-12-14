import { NextResponse, type NextRequest } from "next/server";
import { getCurrentOrg } from "@/lib/get-current-org";
import { safeFileName } from "@/lib/backup-format";
import { exportLimiter } from "@/lib/rate-limit";
import { buildTally, parseRange } from "@/lib/tally-export";
import { loadTallyData } from "@/lib/tally-data";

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
  if (part !== "ledgers" && part !== "vouchers") {
    return NextResponse.json({ error: "Choose ledgers or vouchers." }, { status: 400 });
  }
  const range = parseRange(params.get("from"), params.get("to"));
  if (!range) {
    return NextResponse.json({ error: "Please choose a valid period of up to about a year." }, { status: 400 });
  }

  try {
    const data = await loadTallyData(supabase, org.id, range.from, range.to);
    const built = buildTally(data);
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
