import { notFound } from "next/navigation";
import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import { buildPurchaseReturnLines } from "@/lib/purchase-returns";
import PurchaseReturnForm from "./return-form";

export default async function PurchaseReturnPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Purchases") || role === "mechanic") {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">You don&apos;t have permission to return goods to suppliers.</p>
      </div>
    );
  }

  // all at the same time, instead of one after the other
  const [{ data: bill }, { data: items }, { data: earlier }] = await Promise.all([
    supabase
      .from("purchase_invoices")
      .select("*, suppliers(name)")
      .eq("id", id)
      .eq("organization_id", org.id)
      .single(),
    supabase
      .from("purchase_invoice_items")
      .select("product_id, quantity, total, tax_amount, products(name, sku)")
      .eq("purchase_invoice_id", id),
    supabase
      .from("debit_notes")
      .select("id, debit_note_items(product_id, quantity)")
      .eq("purchase_invoice_id", id)
      .eq("organization_id", org.id),
  ]);

  if (!bill) notFound();

  const returned: Record<string, number> = {};
  for (const note of earlier ?? []) {
    for (const item of (note as any).debit_note_items ?? []) {
      returned[item.product_id] = (returned[item.product_id] ?? 0) + Number(item.quantity);
    }
  }

  const lines = buildPurchaseReturnLines(bill, (items ?? []) as any[], returned);

  return (
    <div className="max-w-2xl space-y-3">
      <div>
        <Link prefetch={false} href={`/purchases/${bill.id}`} className="text-xs text-brand">← Back to the bill</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">Return Goods to Supplier</h1>
        <p className="text-muted-foreground text-xs">
          {bill.invoice_number}
          {bill.supplier_invoice_number ? ` (supplier bill ${bill.supplier_invoice_number})` : ""} • {bill.suppliers?.name ?? "No supplier"}
        </p>
      </div>

      <PurchaseReturnForm
        organizationId={org.id}
        purchaseInvoiceId={bill.id}
        amountDue={Number(bill.amount_due)}
        lines={lines}
      />
    </div>
  );
}
