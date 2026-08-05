import { notFound } from "next/navigation";
import { getCurrentOrg } from "@/lib/get-current-org";
import EditWarehouseForm from "./edit-warehouse-form";

export default async function EditWarehousePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, org } = await getCurrentOrg();

  const { data: warehouse } = await supabase
    .from("warehouses")
    .select("*")
    .eq("id", id)
    .eq("organization_id", org.id)
    .single();

  if (!warehouse) notFound();

  return <EditWarehouseForm warehouse={warehouse} />;
}