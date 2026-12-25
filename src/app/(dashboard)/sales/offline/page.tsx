import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import { isFinancialRole } from "@/lib/report-access";
import { formatMoney } from "@/lib/money";
import { problemText } from "@/lib/offline-bill";
import AutoFilters from "@/components/auto-filters";
import AttentionActions from "./attention-actions";
import WaitingHere from "./waiting-here";

const PAGE_SIZE = 50;
interface Row {
  id: string; slip_no: string; made_at: string; made_by_name: string | null; customer_name: string | null; total: number; status: string; problem: string | null; drop_reason: string | null;
  bill: { items?: { product_id: string; name?: string; quantity: number }[] }; invoice_id: string | null; sales_invoices: { invoice_number: string } | null;
}
const when = (d: string) => new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default async function OfflineBillsPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const { supabase, org, role } = await getCurrentOrg();
  if (!canAccess(role, "Sales") && !isFinancialRole(role)) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don&apos;t have access to Sales.</p></div>;
  }
  const params = await searchParams;
  const q = (params.q ?? "").replace(/[,()%*\\]/g, " ").trim().slice(0, 40);
  const page = Math.max(1, Math.floor(Number(params.page ?? "1")) || 1);
  const columns = "id, slip_no, made_at, made_by_name, customer_name, total, status, problem, drop_reason, bill, invoice_id, sales_invoices(invoice_number)";

  let done = supabase.from("offline_bills").select(columns).eq("organization_id", org.id).neq("status", "attention");
  if (q) done = done.or(`slip_no.ilike.%${q}%,customer_name.ilike.%${q}%`);
  const [{ data: attentionRows, error }, { data: doneRows }] = await Promise.all([
    supabase.from("offline_bills").select(columns).eq("organization_id", org.id).eq("status", "attention").order("made_at").limit(200),
    done.order("made_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE), // one extra row: is there a next page?
  ]);
  const attention = (attentionRows ?? []) as unknown as Row[];
  const rows = ((doneRows ?? []) as unknown as Row[]).slice(0, PAGE_SIZE);
  const more = (doneRows ?? []).length > PAGE_SIZE;

  // what is missing in stock, per bill
  const ids = Array.from(new Set(attention.filter((a) => a.problem?.includes("insufficient_stock")).flatMap((a) => (a.bill.items ?? []).map((i) => i.product_id))));
  const { data: stockRows } = ids.length ? await supabase.from("products").select("id, name, stock").eq("organization_id", org.id).in("id", ids.slice(0, 300)) : { data: [] };
  const stock = new Map((stockRows ?? []).map((p) => [p.id as string, p]));
  const short = (a: Row) => (a.bill.items ?? []).filter((i) => stock.has(i.product_id) && i.quantity > Number(stock.get(i.product_id)!.stock)).map((i) => `${stock.get(i.product_id)!.name}: ${i.quantity} sold, ${stock.get(i.product_id)!.stock} in stock`);
  const link = (p: number) => `/sales/offline?page=${p}${q ? `&q=${encodeURIComponent(q)}` : ""}`;

  return (
    <div className="max-w-3xl space-y-3">
      <div>
        <Link prefetch={false} href="/sales" className="text-xs text-brand">← Back to Sales</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">Offline Bills</h1>
        <p className="text-muted-foreground text-xs">Sales made without internet, and the real bill each one became.</p>
      </div>

      <WaitingHere />

      {error && <div className="bg-card border border-border rounded-lg p-6"><p className="text-red-600 text-xs">Could not load the offline bills. Please try again.</p></div>}

      {attention.length > 0 && (
        <div className="rounded-lg border border-amber-600/50 bg-amber-50 dark:bg-amber-950/30 divide-y divide-amber-600/30">
          <p className="p-3 text-sm font-semibold text-foreground">Needs attention ({attention.length})</p>
          {attention.map((a) => (
            <div key={a.id} className="p-3 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-foreground">{a.slip_no} · {a.customer_name ?? "Walk-in"}</p>
                  <p className="text-[11px] text-muted-foreground">{when(a.made_at)}{a.made_by_name ? ` · ${a.made_by_name}` : ""}</p>
                </div>
                <p className="font-semibold text-foreground whitespace-nowrap">{formatMoney(a.total)}</p>
              </div>
              <p className="text-foreground break-words">{problemText(a.problem)}</p>
              {short(a).length > 0 && <p className="text-foreground">{short(a).join(" · ")}. <Link prefetch={false} href="/inventory/adjust" className="text-brand">Correct the stock</Link></p>}
              <AttentionActions id={a.id} canDrop={role === "owner" || role === "admin"} />
            </div>
          ))}
        </div>
      )}

      <AutoFilters fields={[{ name: "q", type: "search", placeholder: "Search slip number or customer..." }]} />
      <div className="bg-card border border-border rounded-lg divide-y divide-border">
        {rows.length === 0 ? (
          <p className="p-6 text-xs text-muted-foreground">{q ? "Nothing found." : "No sales were made without internet yet."}</p>
        ) : rows.map((r) => (
          <div key={r.id} className="flex items-start justify-between gap-2 p-3 text-xs">
            <div className="min-w-0">
              <p className="text-foreground">{r.slip_no} · {r.customer_name ?? "Walk-in"}</p>
              <p className="text-[11px] text-muted-foreground break-words">{when(r.made_at)}{r.made_by_name ? ` · ${r.made_by_name}` : ""}{r.status === "dropped" ? ` · Removed: ${r.drop_reason}` : ""}</p>
            </div>
            <div className="text-right whitespace-nowrap">
              <p className={r.status === "dropped" ? "line-through text-muted-foreground" : "font-medium text-foreground"}>{formatMoney(r.total)}</p>
              {r.invoice_id && <a href={`/receipt/${r.invoice_id}`} className="text-brand">{r.sales_invoices?.invoice_number ?? "Open bill"}</a>}
            </div>
          </div>
        ))}
      </div>
      {(page > 1 || more) && (
        <div className="flex justify-center gap-2">
          {page > 1 && <Link prefetch={false} href={link(page - 1)} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Newer</Link>}
          {more && <Link prefetch={false} href={link(page + 1)} className="border border-border rounded-md px-3 py-1.5 text-xs text-foreground">Older</Link>}
        </div>
      )}
    </div>
  );
}
