import { notFound } from "next/navigation";
import { getCurrentOrg } from "@/lib/get-current-org";
import EditCustomerForm from "./edit-customer-form";

export default async function EditCustomerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, org } = await getCurrentOrg();

  const { data: customer } = await supabase
    .from("customers")
    .select("*")
    .eq("id", id)
    .eq("organization_id", org.id)
    .single();

  if (!customer) notFound();

  return <EditCustomerForm customer={customer} />;
}