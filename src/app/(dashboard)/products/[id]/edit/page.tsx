import { notFound } from "next/navigation";
import { getCurrentOrg } from "@/lib/get-current-org";
import { canManageCatalogue } from "@/lib/permissions";
import EditProductForm from "./edit-product-form";

const DEFAULT_CATEGORIES = ["cycle", "accessory", "spare_part", "service_item"];

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, org, role } = await getCurrentOrg();
  if (!canManageCatalogue(role)) {
    return <div className="bg-card border border-border rounded-lg p-6"><p className="text-muted-foreground text-xs">Only owners, admins and managers can change products.</p></div>;
  }

  // all at the same time, instead of one after the other
  const [{ data: product }, { data: categoryRows }] = await Promise.all([
    supabase
      .from("products")
      .select("*")
      .eq("id", id)
      .eq("organization_id", org.id)
      .single(),
    supabase.rpc("get_product_categories", { p_organization_id: org.id }),
  ]);

  if (!product) notFound();
  const existing: string[] = (categoryRows ?? []).map((c: any) => c.category);
  const categories = Array.from(new Set([...DEFAULT_CATEGORIES, ...existing]));

  return <EditProductForm product={product} categories={categories} />;
}