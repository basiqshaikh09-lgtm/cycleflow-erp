import { notFound } from "next/navigation";
import { getCurrentOrg } from "@/lib/get-current-org";
import EditCustomerForm from "./edit-customer-form";
import CustomerCommunicationLog from "./customer-communication-log";

export default async function EditCustomerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, org } = await getCurrentOrg();

  // all at the same time, instead of one after the other
  const [{ data: customer }, { data: logs }] = await Promise.all([
    supabase
      .from("customers")
      .select("*")
      .eq("id", id)
      .eq("organization_id", org.id)
      .single(),
    supabase
      .from("customer_communications")
      .select("id, type, message, created_at")
      .eq("customer_id", id)
      .order("created_at", { ascending: false }),
  ]);

  if (!customer) notFound();

  return (
    <div className="max-w-2xl space-y-6">
      <EditCustomerForm customer={customer} />
      <CustomerCommunicationLog
        organizationId={org.id}
        customerId={customer.id}
        initialLogs={logs ?? []}
      />
    </div>
  );
}