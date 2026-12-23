import { notFound } from "next/navigation";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canManageCatalogue } from "@/lib/permissions";
import EditWarehouseForm from "./edit-warehouse-form";

export default async function EditWarehousePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, org, role } = await getCurrentOrg();
  if (!canManageCatalogue(role)) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">Only owners, admins and managers can change warehouses.</p></div>;
  }

  const { data: warehouse } = await supabase
    .from("warehouses")
    .select("*")
    .eq("id", id)
    .eq("organization_id", org.id)
    .single();

  if (!warehouse) notFound();

  return <EditWarehouseForm warehouse={warehouse} />;
}