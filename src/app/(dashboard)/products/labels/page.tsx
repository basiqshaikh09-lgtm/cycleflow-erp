import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import { ean13Svg, toEan13 } from "@/lib/barcode";
import { formatMoney } from "@/lib/money";
import PrintButton from "./print-button";
import CreateMissingButton from "./create-missing-button";

const MAX_PRODUCTS = 300;
const MAX_LABELS = 600;

type Product = { id: string; name: string; sku: string | null; barcode: string | null; selling_price: number | null; mrp: number | null };

export default async function BarcodeLabelsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; copies?: string }>;
}) {
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Products")) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">You don&apos;t have access to Products.</p></div>;
  }

  const params = await searchParams;
  const q = (params.q ?? "").replace(/[,()%*\\]/g, " ").trim();
  const category = (params.category ?? "").trim();
  const copiesIn = Number(params.copies);
  const copies = Number.isInteger(copiesIn) ? Math.min(10, Math.max(1, copiesIn)) : 1;
  const canCreate = role === "owner" || role === "admin" || role === "manager";

  const { count: missingCount } = await supabase
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", org.id)
    .or("barcode.is.null,barcode.eq.");

  let query = supabase
    .from("products")
    .select("id, name, sku, barcode, selling_price, mrp")
    .eq("organization_id", org.id);
  if (q) query = query.or(`name.ilike.%${q}%,sku.ilike.%${q}%,barcode.ilike.%${q}%`);
  if (category) query = query.eq("category", category);
  const { data, error } = await query.order("name").order("id").range(0, MAX_PRODUCTS - 1);
  if (error) console.error("Label list failed:", error.message);

  const products = (data ?? []) as Product[];
  const printable = products
    .map((p) => ({ p, code: toEan13(p.barcode) }))
    .filter((x): x is { p: Product; code: string } => x.code !== null);
  const skipped = products.length - printable.length;

  const labels: { p: Product; code: string }[] = [];
  for (const x of printable) for (let i = 0; i < copies && labels.length < MAX_LABELS; i++) labels.push(x);
  const cut = printable.length * copies > MAX_LABELS;

  return (
    <div className="space-y-3">
      <div className="print:hidden space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-foreground">Barcode labels</h1>
            <p className="text-muted-foreground text-xs">Permanent EAN-13 barcodes. They never expire. Print on sticker paper and stick on the item.</p>
          </div>
          <div className="flex gap-2">
            <Link prefetch={false} href="/products" className="border border-border rounded-md px-3 py-1.5 text-xs font-medium text-foreground">Back to products</Link>
            {labels.length > 0 && <PrintButton />}
          </div>
        </div>

        <form method="get" className="bg-card border border-border rounded-lg p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <label className="text-xs text-muted-foreground space-y-1 block sm:col-span-2">
            <span>Search name, SKU or barcode</span>
            <input name="q" defaultValue={q} className="w-full border border-border bg-background text-foreground rounded-md p-2 text-sm" />
          </label>
          <label className="text-xs text-muted-foreground space-y-1 block">
            <span>Labels per product</span>
            <input name="copies" type="number" min={1} max={10} defaultValue={copies} className="w-full border border-border bg-background text-foreground rounded-md p-2 text-sm" />
          </label>
          <input type="hidden" name="category" value={category} />
          <button type="submit" className="bg-primary text-primary-foreground rounded-md px-3 py-2 text-xs font-medium">Show</button>
        </form>

        {(missingCount ?? 0) > 0 && canCreate && (
          <div className="bg-card border border-border rounded-lg p-4 space-y-1.5">
            <p className="text-xs text-foreground">{missingCount} product(s) have no barcode yet.</p>
            <CreateMissingButton organizationId={org.id} missing={missingCount ?? 0} />
          </div>
        )}
        {(missingCount ?? 0) > 0 && !canCreate && (
          <p className="text-xs text-muted-foreground">{missingCount} product(s) have no barcode yet. Ask an owner, admin or manager to create them.</p>
        )}

        {error && <p className="text-xs text-red-600">Could not load products. Please try again.</p>}
        {products.length >= MAX_PRODUCTS && <p className="text-xs text-muted-foreground">Showing the first {MAX_PRODUCTS} products. Search to narrow the list.</p>}
        {cut && <p className="text-xs text-muted-foreground">Limited to {MAX_LABELS} labels at a time. Search to print the rest.</p>}
        {skipped > 0 && (
          <p className="text-xs text-muted-foreground">
            {skipped} product(s) are not shown because their barcode is empty or is not a standard EAN-13 or UPC-A (for example a code typed by hand). Factory-packed items already carry their own printed barcode.
          </p>
        )}
        <p className="text-xs text-muted-foreground">{labels.length} label(s) ready.</p>
      </div>

      {labels.length === 0 ? (
        <p className="text-xs text-muted-foreground print:hidden">Nothing to print yet.</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 print:grid-cols-4 print:gap-1">
          {labels.map(({ p, code }, i) => (
            <div key={`${p.id}-${i}`} className="border border-dashed border-border rounded-md p-2 bg-white text-black break-inside-avoid">
              <p className="text-[10px] font-medium leading-tight line-clamp-2 min-h-[2.2em]">{p.name}</p>
              <div dangerouslySetInnerHTML={{ __html: ean13Svg(code) }} />
              <div className="flex justify-between text-[10px] leading-tight">
                <span className="truncate">{p.sku ?? ""}</span>
                <span className="font-semibold">{formatMoney(Number(p.mrp ?? 0) > 0 ? p.mrp : p.selling_price)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
