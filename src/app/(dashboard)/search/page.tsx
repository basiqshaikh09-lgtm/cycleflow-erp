import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const { supabase, org } = await getCurrentOrg();
  const term = (q ?? "").trim();

  if (!term) {
    return (
      <div className="space-y-3">
        <h1 className="text-xl font-bold text-foreground">Search</h1>
        <p className="text-muted-foreground text-xs">Type something in the search bar above.</p>
      </div>
    );
  }

  const like = `%${term}%`;

  const [
    { data: products }, { data: customers }, { data: suppliers }, { data: invoices },
    { data: repairs }, { data: employees }, { data: expenses }, { data: purchaseInvoices },
    { data: purchaseOrders }, { data: leads },
  ] = await Promise.all([
    supabase.from("products").select("id, name, sku").eq("organization_id", org.id).or(`name.ilike.${like},sku.ilike.${like}`).limit(10),
    supabase.from("customers").select("id, name, phone").eq("organization_id", org.id).or(`name.ilike.${like},phone.ilike.${like}`).limit(10),
    supabase.from("suppliers").select("id, name").eq("organization_id", org.id).ilike("name", like).limit(10),
    supabase.from("sales_invoices").select("id, invoice_number").eq("organization_id", org.id).ilike("invoice_number", like).limit(10),
    supabase.from("repair_tickets").select("id, problem, customers(name)").eq("organization_id", org.id).ilike("problem", like).limit(10),
    supabase.from("employees").select("id, name").eq("organization_id", org.id).ilike("name", like).limit(10),
    supabase.from("expenses").select("id, description, amount").eq("organization_id", org.id).ilike("description", like).limit(10),
    supabase.from("purchase_invoices").select("id, invoice_number").eq("organization_id", org.id).ilike("invoice_number", like).limit(10),
    supabase.from("purchase_orders").select("id, po_number, suppliers(name)").eq("organization_id", org.id).ilike("po_number", like).limit(10),
    supabase.from("leads").select("id, name, phone").eq("organization_id", org.id).or(`name.ilike.${like},phone.ilike.${like}`).limit(10),
  ]);

  const noResults = !products?.length && !customers?.length && !suppliers?.length && !invoices?.length &&
    !repairs?.length && !employees?.length && !expenses?.length && !purchaseInvoices?.length &&
    !purchaseOrders?.length && !leads?.length;

  return (
    <div className="space-y-3 max-w-xl">
      <h1 className="text-xl font-bold text-foreground">Search results for "{term}"</h1>

      {noResults && <p className="text-muted-foreground text-xs">No results found.</p>}

      {!!products?.length && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <h2 className="font-semibold text-xs px-3 py-2 border-b border-border text-foreground">Products</h2>
          <div className="divide-y divide-border">
            {products.map((p) => <Link key={p.id} href="/products" className="block px-3 py-2 hover:bg-muted text-xs text-foreground">{p.name} <span className="text-muted-foreground">({p.sku})</span></Link>)}
          </div>
        </div>
      )}

      {!!customers?.length && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <h2 className="font-semibold text-xs px-3 py-2 border-b border-border text-foreground">Customers</h2>
          <div className="divide-y divide-border">
            {customers.map((c) => <Link key={c.id} href="/customers" className="block px-3 py-2 hover:bg-muted text-xs text-foreground">{c.name} <span className="text-muted-foreground">{c.phone}</span></Link>)}
          </div>
        </div>
      )}

      {!!suppliers?.length && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <h2 className="font-semibold text-xs px-3 py-2 border-b border-border text-foreground">Suppliers</h2>
          <div className="divide-y divide-border">
            {suppliers.map((s) => <Link key={s.id} href="/suppliers" className="block px-3 py-2 hover:bg-muted text-xs text-foreground">{s.name}</Link>)}
          </div>
        </div>
      )}

      {!!invoices?.length && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <h2 className="font-semibold text-xs px-3 py-2 border-b border-border text-foreground">Sales Invoices</h2>
          <div className="divide-y divide-border">
            {invoices.map((inv) => <Link key={inv.id} href="/sales" className="block px-3 py-2 hover:bg-muted text-xs text-foreground">{inv.invoice_number}</Link>)}
          </div>
        </div>
      )}

      {!!purchaseInvoices?.length && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <h2 className="font-semibold text-xs px-3 py-2 border-b border-border text-foreground">Purchase Invoices</h2>
          <div className="divide-y divide-border">
            {purchaseInvoices.map((inv) => <Link key={inv.id} href="/purchases" className="block px-3 py-2 hover:bg-muted text-xs text-foreground">{inv.invoice_number}</Link>)}
          </div>
        </div>
      )}

      {!!purchaseOrders?.length && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <h2 className="font-semibold text-xs px-3 py-2 border-b border-border text-foreground">Purchase Orders</h2>
          <div className="divide-y divide-border">
            {purchaseOrders.map((po: any) => <Link key={po.id} href={`/purchases/orders/${po.id}`} className="block px-3 py-2 hover:bg-muted text-xs text-foreground">{po.po_number} <span className="text-muted-foreground">— {po.suppliers?.name}</span></Link>)}
          </div>
        </div>
      )}

      {!!repairs?.length && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <h2 className="font-semibold text-xs px-3 py-2 border-b border-border text-foreground">Repairs</h2>
          <div className="divide-y divide-border">
            {repairs.map((r: any) => <Link key={r.id} href={`/repairs/${r.id}`} className="block px-3 py-2 hover:bg-muted text-xs text-foreground">{r.problem} <span className="text-muted-foreground">— {r.customers?.name}</span></Link>)}
          </div>
        </div>
      )}

      {!!employees?.length && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <h2 className="font-semibold text-xs px-3 py-2 border-b border-border text-foreground">Employees</h2>
          <div className="divide-y divide-border">
            {employees.map((e) => <Link key={e.id} href="/employees" className="block px-3 py-2 hover:bg-muted text-xs text-foreground">{e.name}</Link>)}
          </div>
        </div>
      )}

      {!!expenses?.length && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <h2 className="font-semibold text-xs px-3 py-2 border-b border-border text-foreground">Expenses</h2>
          <div className="divide-y divide-border">
            {expenses.map((e) => <Link key={e.id} href="/expenses" className="block px-3 py-2 hover:bg-muted text-xs text-foreground">{e.description} <span className="text-muted-foreground">₹{e.amount}</span></Link>)}
          </div>
        </div>
      )}

      {!!leads?.length && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <h2 className="font-semibold text-xs px-3 py-2 border-b border-border text-foreground">Leads</h2>
          <div className="divide-y divide-border">
            {leads.map((l) => <Link key={l.id} href="/crm/leads" className="block px-3 py-2 hover:bg-muted text-xs text-foreground">{l.name} <span className="text-muted-foreground">{l.phone}</span></Link>)}
          </div>
        </div>
      )}
    </div>
  );
}