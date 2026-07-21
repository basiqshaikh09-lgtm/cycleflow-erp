import { notFound } from "next/navigation";
import { getCurrentOrg } from "@/lib/get-current-org";
import ProductLabel from "./product-label";

export default async function ProductLabelPage({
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

  if (!product) {
    notFound();
  }

  return <ProductLabel product={product} orgName={org.name} />;
}