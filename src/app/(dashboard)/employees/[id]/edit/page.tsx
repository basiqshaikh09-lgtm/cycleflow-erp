import { notFound } from "next/navigation";
import { getCurrentOrg } from "@/lib/get-current-org";
import EditEmployeeForm from "./edit-employee-form";

export default async function EditEmployeePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, org } = await getCurrentOrg();

  const { data: employee } = await supabase
    .from("employees")
    .select("*")
    .eq("id", id)
    .eq("organization_id", org.id)
    .single();

  if (!employee) notFound();

  return <EditEmployeeForm employee={employee} />;
}