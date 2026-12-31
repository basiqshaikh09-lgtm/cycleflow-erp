import { notFound } from "next/navigation";
import Link from "next/link";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canAccess } from "@/lib/permissions";
import { buildReturnLines, maxReturnable } from "@/lib/returns";
import ReturnForm from "./return-form";

export default async function ReturnPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, org, role } = await getCurrentOrg();

  if (!canAccess(role, "Sales")) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <p className="text-muted-foreground text-xs">You don't have access to Sales.</p>
      </div>
    );
  }

  // all at the same time, instead of one after the other
  const [{ data: invoice }, { data: items }, { data: earlier }] = await Promise.all([
    supabase
      .from("sales_invoices")
      .select("*, customers(name)")
      .eq("id", id)
      .eq("organization_id", org.id)
      .eq("type", "invoice")
      .single(),
    supabase
      .from("sales_invoice_items")
      .select("*, products(name, sku)")
      .eq("invoice_id", id),
    supabase
      .from("credit_notes")
      .select("id, credit_note_items(product_id, quantity)")
      .eq("sales_invoice_id", id)
      .eq("organization_id", org.id),
  ]);

  if (!invoice) notFound();

  const returned: Record<string, number> = {};
  for (const note of earlier ?? []) {
    for (const item of (note as any).credit_note_items ?? []) {
      returned[item.product_id] = (returned[item.product_id] ?? 0) + Number(item.quantity);
    }
  }

  const lines = buildReturnLines(invoice, items ?? [], returned);
  const allReturned = lines.length > 0 && lines.every((l) => maxReturnable(l) === 0);

  return (
    <div className="max-w-2xl space-y-3">
      <div>
        <Link prefetch={false} href="/sales" className="text-xs text-brand">← Back to Sales</Link>
        <h1 className="text-xl font-bold text-foreground mt-1">Return Items</h1>
        <p className="text-muted-foreground text-xs">
          {invoice.invoice_number} • {invoice.customers?.name ?? "Walk-in"}
        </p>
      </div>

      {allReturned ? (
        <div className="bg-card border border-border rounded-lg p-4 space-y-2">
          <p className="text-sm text-foreground">Everything on this bill is already returned.</p>
          <Link prefetch={false} href="/sales/returns" className="text-xs text-brand">See the returns</Link>
        </div>
      ) : (
        <ReturnForm
          organizationId={org.id}
          invoiceId={invoice.id}
          amountDue={Number(invoice.amount_due)}
          lines={lines}
        />
      )}
    </div>
  );
}