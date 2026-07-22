import { notFound } from "next/navigation";
import { getCurrentOrg } from "@/lib/get-current-org";
import ReturnForm from "./return-form";

export default async function ReturnPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, org } = await getCurrentOrg();

  const { data: invoice } = await supabase
    .from("sales_invoices")
    .select("*, customers(name)")
    .eq("id", id)
    .eq("organization_id", org.id)
    .single();

  if (!invoice) notFound();

  const { data: items } = await supabase
    .from("sales_invoice_items")
    .select("*, products(name, sku)")
    .eq("invoice_id", id);

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Return Items</h1>
        <p className="text-slate-500">
          {invoice.invoice_number} — {invoice.customers?.name ?? "Walk-in"}
        </p>
      </div>

      <ReturnForm
        organizationId={org.id}
        invoiceId={invoice.id}
        customerId={invoice.customer_id}
        items={items ?? []}
      />
    </div>
  );
}