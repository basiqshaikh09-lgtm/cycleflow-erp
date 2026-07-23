import { notFound } from "next/navigation";
import { getCurrentOrg } from "@/lib/get-current-org";
import EditSupplierForm from "./edit-supplier-form";

export default async function EditSupplierPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, org } = await getCurrentOrg();

  const { data: supplier } = await supabase
    .from("suppliers")
    .select("*")
    .eq("id", id)
    .eq("organization_id", org.id)
    .single();

  if (!supplier) notFound();

  return <EditSupplierForm supplier={supplier} />;
}