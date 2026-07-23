import { notFound } from "next/navigation";
import { getCurrentOrg } from "@/lib/get-current-org";
import EditProductForm from "./edit-product-form";

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, org } = await getCurrentOrg();

  const { data: product } = await supabase
    .from("products")
    .select("*")
    .eq("id", id)
    .eq("organization_id", org.id)
    .single();

  if (!product) notFound();

  return <EditProductForm product={product} />;
}