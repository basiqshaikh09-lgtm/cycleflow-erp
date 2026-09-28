import { notFound } from "next/navigation";
import { getCurrentOrg } from "@/lib/get-current-org";
import EditProductForm from "./edit-product-form";

const DEFAULT_CATEGORIES = ["cycle", "accessory", "spare_part", "service_item"];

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

  const { data: categoryRows } = await supabase.rpc("get_product_categories", { p_organization_id: org.id });
  const existing: string[] = (categoryRows ?? []).map((c: any) => c.category);
  const categories = Array.from(new Set([...DEFAULT_CATEGORIES, ...existing]));

  return <EditProductForm product={product} categories={categories} />;
}