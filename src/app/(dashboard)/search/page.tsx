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
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">Search</h1>
        <p className="text-slate-500">Type something in the search bar above.</p>
      </div>
    );
  }

  const like = `%${term}%`;

  const [
    { data: products },
    { data: customers },
    { data: suppliers },
    { data: invoices },
    { data: repairs },
  ] = await Promise.all([
    supabase
      .from("products")
      .select("id, name, sku")
      .eq("organization_id", org.id)
      .or(`name.ilike.${like},sku.ilike.${like}`)
      .limit(10),
    supabase
      .from("customers")
      .select("id, name, phone")
      .eq("organization_id", org.id)
      .or(`name.ilike.${like},phone.ilike.${like}`)
      .limit(10),
    supabase
      .from("suppliers")
      .select("id, name")
      .eq("organization_id", org.id)
      .ilike("name", like)
      .limit(10),
    supabase
      .from("sales_invoices")
      .select("id, invoice_number")
      .eq("organization_id", org.id)
      .ilike("invoice_number", like)
      .limit(10),
    supabase
      .from("repair_tickets")
      .select("id, problem, customers(name)")
      .eq("organization_id", org.id)
      .ilike("problem", like)
      .limit(10),
  ]);

  const noResults =
    !products?.length &&
    !customers?.length &&
    !suppliers?.length &&
    !invoices?.length &&
    !repairs?.length;

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-3xl font-bold">Search results for "{term}"</h1>
      </div>

      {noResults && (
        <p className="text-slate-500">No results found across products, customers, suppliers, sales, or repairs.</p>
      )}

      {!!products?.length && (
        <div className="bg-white rounded-2xl border overflow-hidden">
          <h2 className="font-semibold p-4 border-b">Products</h2>
          <div className="divide-y">
            {products.map((p) => (
              <Link key={p.id} href="/products" className="block p-4 hover:bg-slate-50 text-sm">
                {p.name} <span className="text-slate-400">({p.sku})</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {!!customers?.length && (
        <div className="bg-white rounded-2xl border overflow-hidden">
          <h2 className="font-semibold p-4 border-b">Customers</h2>
          <div className="divide-y">
            {customers.map((c) => (
              <Link key={c.id} href="/customers" className="block p-4 hover:bg-slate-50 text-sm">
                {c.name} <span className="text-slate-400">{c.phone}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {!!suppliers?.length && (
        <div className="bg-white rounded-2xl border overflow-hidden">
          <h2 className="font-semibold p-4 border-b">Suppliers</h2>
          <div className="divide-y">
            {suppliers.map((s) => (
              <Link key={s.id} href="/suppliers" className="block p-4 hover:bg-slate-50 text-sm">
                {s.name}
              </Link>
            ))}
          </div>
        </div>
      )}

      {!!invoices?.length && (
        <div className="bg-white rounded-2xl border overflow-hidden">
          <h2 className="font-semibold p-4 border-b">Sales Invoices</h2>
          <div className="divide-y">
            {invoices.map((inv) => (
              <Link key={inv.id} href="/sales" className="block p-4 hover:bg-slate-50 text-sm">
                {inv.invoice_number}
              </Link>
            ))}
          </div>
        </div>
      )}

      {!!repairs?.length && (
        <div className="bg-white rounded-2xl border overflow-hidden">
          <h2 className="font-semibold p-4 border-b">Repairs</h2>
          <div className="divide-y">
            {repairs.map((r: any) => (
              <Link key={r.id} href={`/repairs/${r.id}`} className="block p-4 hover:bg-slate-50 text-sm">
                {r.problem} <span className="text-slate-400">— {r.customers?.name}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}