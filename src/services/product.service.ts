import { createClient } from "@/lib/supabase/client";

export interface ProductInput {
  organization_id: string;
  name: string;
  sku: string;
  barcode?: string;
  category: string;
  brand?: string;
  hsn?: string;
  bin_location?: string;
  purchase_price: number;
  selling_price: number;
  dealer_price?: number;
  mrp?: number;
  stock: number;
  min_stock: number;
  gst_rate?: number;
  price_type?: string;
}

export async function createProduct(data: ProductInput) {
  const supabase = createClient();
  return await supabase.from("products").insert(data).select().single();
}

export async function deleteProduct(productId: string) {
  const supabase = createClient();
  return await supabase.from("products").delete().eq("id", productId);
}