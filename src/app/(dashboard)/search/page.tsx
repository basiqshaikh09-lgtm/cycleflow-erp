import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import { formatMoney } from "@/lib/money";

type Hit = { key: string; href: string; title: string; sub?: string };

const LIMIT = 10;

function Section({ title, hits }: { title: string; hits: Hit[] }) {
  if (!hits.length) return null;
  return (
    <div className="bg-card border border-border rounded-lg overflow-hidden">
      <h2 className="font-semibold text-xs px-3 py-2 border-b border-border text-foreground">{title}</h2>
      <div className="divide-y divide-border">
        {hits.map((h) => (
          h.href.startsWith("/receipt/") ? (
            // the bill is a separate printable page: open it with a normal page load
            <a key={h.key} href={h.href} className="block px-3 py-2 hover:bg-muted text-xs text-foreground">
              {h.title} {h.sub && <span className="text-muted-foreground">{h.sub}</span>}
            </a>
          ) : (
            <Link prefetch={false} key={h.key} href={h.href} className="block px-3 py-2 hover:bg-muted text-xs text-foreground">
              {h.title} {h.sub && <span className="text-muted-foreground">{h.sub}</span>}
            </Link>
          )
        ))}
      </div>
    </div>
  );
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const { supabase, org, role } = await getCurrentOrg();
  // Characters that have a meaning inside a database filter are turned into spaces.
  const term = (q ?? "").replace(/[,()%*\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);

  if (!term) {
    return (
      <div className="space-y-3">
        <h1 className="text-xl font-bold text-foreground">Search</h1>
        <p className="text-muted-foreground text-xs">Type a bill number, product name, SKU, barcode, customer name or phone number in the search bar at the top.</p>
      </div>
    );
  }

  const like = `%${term}%`;
  const can = (area: string) => canAccess(role, area);
  const none = Promise.resolve({ data: [] as any[] });

  // Customers whose name or phone match, so their bills can be found too.
  const customerMatches = can("Customers") || can("Sales")
    ? (await supabase.from("customers").select("id, name, phone").eq("organization_id", org.id).or(`name.ilike.${like},phone.ilike.${like}`).limit(20)).data ?? []
    : [];
  const customerIds = customerMatches.map((c: any) => c.id as string);

  const invoiceFilter = customerIds.length
    ? `invoice_number.ilike.${like},customer_id.in.(${customerIds.join(",")})`
    : `invoice_number.ilike.${like}`;

  const [
    { data: products }, { data: suppliers }, { data: invoices },
    { data: repairs }, { data: employees }, { data: expenses }, { data: purchaseInvoices },
    { data: purchaseOrders }, { data: leads },
  ] = await Promise.all([
    can("Products")
      ? supabase.from("products").select("id, name, sku, barcode, stock").eq("organization_id", org.id).or(`name.ilike.${like},sku.ilike.${like},barcode.ilike.${like}`).order("name").limit(LIMIT)
      : none,
    can("Suppliers")
      ? supabase.from("suppliers").select("id, name").eq("organization_id", org.id).ilike("name", like).limit(LIMIT)
      : none,
    can("Sales")
      ? supabase.from("sales_invoices").select("id, invoice_number, total, created_at, customers(name)").eq("organization_id", org.id).eq("type", "invoice").or(invoiceFilter).order("created_at", { ascending: false }).limit(LIMIT)
      : none,
    can("Repairs")
      ? supabase.from("repair_tickets").select("id, problem, customers(name)").eq("organization_id", org.id).ilike("problem", like).limit(LIMIT)
      : none,
    can("Employees")
      ? supabase.from("employees").select("id, name").eq("organization_id", org.id).ilike("name", like).limit(LIMIT)
      : none,
    can("Expenses")
      ? supabase.from("expenses").select("id, description, amount").eq("organization_id", org.id).ilike("description", like).limit(LIMIT)
      : none,
    can("Purchases")
      ? supabase.from("purchase_invoices").select("id, invoice_number").eq("organization_id", org.id).ilike("invoice_number", like).limit(LIMIT)
      : none,
    can("Purchases")
      ? supabase.from("purchase_orders").select("id, po_number, suppliers(name)").eq("organization_id", org.id).ilike("po_number", like).limit(LIMIT)
      : none,
    supabase.from("leads").select("id, name, phone").eq("organization_id", org.id).or(`name.ilike.${like},phone.ilike.${like}`).limit(LIMIT),
  ]);

  const sections: { title: string; hits: Hit[] }[] = [
    {
      title: "Sales bills",
      hits: (invoices ?? []).map((inv: any) => ({
        key: inv.id,
        href: `/receipt/${inv.id}`,
        title: inv.invoice_number,
        sub: `· ${inv.customers?.name ?? "Walk-in"} · ${formatMoney(inv.total)} · ${new Date(inv.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}`,
      })),
    },
    {
      title: "Products",
      hits: (products ?? []).map((p: any) => ({
        key: p.id,
        href: `/products?q=${encodeURIComponent(p.sku || p.name)}`,
        title: p.name,
        sub: `(${p.sku ?? "no SKU"})${p.barcode ? ` · ${p.barcode}` : ""} · stock ${p.stock ?? 0}`,
      })),
    },
    {
      title: "Customers",
      hits: can("Customers")
        ? customerMatches.slice(0, LIMIT).map((c: any) => ({ key: c.id, href: `/customers/${c.id}/edit`, title: c.name, sub: c.phone ?? "" }))
        : [],
    },
    { title: "Suppliers", hits: (suppliers ?? []).map((s: any) => ({ key: s.id, href: `/suppliers/${s.id}/edit`, title: s.name })) },
    { title: "Purchase bills", hits: (purchaseInvoices ?? []).map((p: any) => ({ key: p.id, href: `/purchases/${p.id}`, title: p.invoice_number })) },
    {
      title: "Purchase orders",
      hits: (purchaseOrders ?? []).map((po: any) => ({ key: po.id, href: `/purchases/orders/${po.id}`, title: po.po_number, sub: po.suppliers?.name ? `— ${po.suppliers.name}` : "" })),
    },
    {
      title: "Repairs",
      hits: (repairs ?? []).map((r: any) => ({ key: r.id, href: `/repairs/${r.id}`, title: r.problem, sub: r.customers?.name ? `— ${r.customers.name}` : "" })),
    },
    { title: "Employees", hits: (employees ?? []).map((e: any) => ({ key: e.id, href: `/employees/${e.id}/edit`, title: e.name })) },
    { title: "Expenses", hits: (expenses ?? []).map((e: any) => ({ key: e.id, href: "/expenses", title: e.description, sub: formatMoney(e.amount) })) },
    { title: "Leads", hits: (leads ?? []).map((l: any) => ({ key: l.id, href: "/crm/leads", title: l.name, sub: l.phone ?? "" })) },
  ];

  const noResults = sections.every((s) => s.hits.length === 0);

  return (
    <div className="space-y-3 max-w-xl">
      <h1 className="text-xl font-bold text-foreground">Search results for &quot;{term}&quot;</h1>
      {noResults && <p className="text-muted-foreground text-xs">No results found. Try part of a name, a phone number, a bill number or a barcode.</p>}
      {sections.map((s) => <Section key={s.title} title={s.title} hits={s.hits} />)}
    </div>
  );
}
