import { roundMoney } from "./money";

export interface ReturnLine {
  product_id: string;
  name: string;
  sku: string;
  sold: number;
  returned: number;
  paid: number; // what the customer actually paid for this product, after discount
}

export interface InvoiceForReturn {
  subtotal: number | string;
  tax: number | string;
  total: number | string;
}

export interface InvoiceItemForReturn {
  product_id: string;
  quantity: number;
  total: number | string;
  tax_amount?: number | string | null;
  discount_amount?: number | string | null;
  price_mode?: string | null;
  products?: { name?: string | null; sku?: string | null } | null;
}

// Mirrors create_credit_note in the database.
export function buildReturnLines(
  invoice: InvoiceForReturn,
  items: InvoiceItemForReturn[],
  returnedByProduct: Record<string, number>
): ReturnLine[] {
  const base = Number(invoice.subtotal) + Number(invoice.tax);
  const factor = base > 0 ? Number(invoice.total) / base : 1;
  const lines = new Map<string, ReturnLine>();

  for (const item of items) {
    const paid =
      item.price_mode === "inclusive"
        ? Number(item.total) - Number(item.discount_amount ?? 0)
        : (Number(item.total) + Number(item.tax_amount ?? 0)) * factor;

    const existing = lines.get(item.product_id);
    if (existing) {
      existing.sold += item.quantity;
      existing.paid += paid;
    } else {
      lines.set(item.product_id, {
        product_id: item.product_id,
        name: item.products?.name ?? "Product",
        sku: item.products?.sku ?? "",
        sold: item.quantity,
        returned: returnedByProduct[item.product_id] ?? 0,
        paid,
      });
    }
  }

  return Array.from(lines.values());
}

export function maxReturnable(line: ReturnLine): number {
  return Math.max(line.sold - line.returned, 0);
}

export function refundFor(line: ReturnLine, quantity: number): number {
  if (quantity <= 0 || line.sold <= 0) return 0;
  const qty = Math.min(quantity, maxReturnable(line));
  return (
    roundMoney((line.paid * (line.returned + qty)) / line.sold) -
    roundMoney((line.paid * line.returned) / line.sold)
  );
}

export type ReturnState = "none" | "part" | "all";

// Has everything on the bill come back, a part of it, or nothing?
export function returnState(sold: { quantity: number | string }[], returned: { quantity: number | string }[]): ReturnState {
  const add = (rows: { quantity: number | string }[]) => rows.reduce((s, r) => s + Number(r.quantity), 0);
  const back = add(returned);
  if (back <= 0) return "none";
  return back >= add(sold) ? "all" : "part";
}
