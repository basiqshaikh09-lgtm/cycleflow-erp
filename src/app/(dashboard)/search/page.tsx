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

  const [{ data: products }, { data: customers }, { data: suppliers }, { data: invoices }, { data: repairs }] = await Promise.all([
    supabase.from("products").select("id, name, sku").eq("organization_id", org.id).or(`name.ilike.${like},sku.ilike.${like}`).limit(10),
    supabase.from("customers").select("id, name, phone").eq("organization_id", org.id).or(`name.ilike.${like},phone.ilike.${like}`).limit(10),
    supabase.from("suppliers").select("id, name").eq("organization_id", org.id).ilike("name", like).limit(10),
    supabase.from("sales_invoices").select("id, invoice_number").eq("organization_id", org.id).ilike("invoice_number", like).limit(10),
    supabase.from("repair_tickets").select("id, problem, customers(name)").eq("organization_id", org.id).ilike("problem", like).limit(10),
  ]);

  const noResults = !products?.length && !customers?.length && !suppliers?.length && !invoices?.length && !repairs?.length;

  return (
    <div className="space-y-3 max-w-xl">
      <h1 className="text-xl font-bold text-foreground">Search results for "{term}"</h1>

      {noResults && <p className="text-muted-foreground text-xs">No results found across products, customers, suppliers, sales, or repairs.</p>}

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

      {!!repairs?.length && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <h2 className="font-semibold text-xs px-3 py-2 border-b border-border text-foreground">Repairs</h2>
          <div className="divide-y divide-border">
            {repairs.map((r: any) => <Link key={r.id} href={`/repairs/${r.id}`} className="block px-3 py-2 hover:bg-muted text-xs text-foreground">{r.problem} <span className="text-muted-foreground">— {r.customers?.name}</span></Link>)}
          </div>
        </div>
      )}
    </div>
  );
}