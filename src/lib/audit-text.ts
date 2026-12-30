// Turns a saved change into words. Values come from the database as text.
export interface AuditChange { field: string; from: string | number | null; to: string | number | null }

const FIELD: Record<string, string> = {
  name: "name", sku: "SKU", barcode: "barcode", hsn: "HSN", gst_rate: "GST rate", purchase_price: "purchase price", selling_price: "selling price",
  mrp: "MRP", dealer_price: "dealer price", gst: "GST number", gst_number: "GST number", upi_id: "UPI ID", credit_limit: "credit limit", pricing_tier: "price type",
  bank_account_number: "bank account", bank_ifsc: "IFSC", pay_type: "pay type", pay_rate: "pay", invoice_prefix: "bill prefix",
  auto_backup_enabled: "nightly backup", discount_type: "type", discount_value: "discount", tax_percent: "GST rate", written_off: "written off",
  as_on: "date", bank: "bank balance", cash: "cash", stock_value: "stock value", quantity: "quantity", type: "reason", amount: "amount",
  bill_total: "total", amount_due: "still to pay", money_back: "money given back", payment_method: "payment type",
  counted: "counted", expected: "should be", difference: "difference",
};
const MONEY = new Set(["purchase_price", "selling_price", "mrp", "dealer_price", "credit_limit", "pay_rate", "written_off", "bank", "cash", "stock_value", "amount", "discount", "counted", "expected", "difference", "bill_total", "amount_due", "money_back"]);
const PERCENT = new Set(["gst_rate", "tax_percent"]);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WORDS: Record<string, string> = { true: "on", false: "off", restock: "stock added by hand", correction: "correction", damaged: "damaged", lost: "lost", found: "found" };

function show(field: string, v: string | number | null): string {
  if (v === null || v === "") return "empty";
  if (MONEY.has(field)) return `${Number(v) < 0 ? "-" : ""}₹${Math.abs(Number(v)).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  if (PERCENT.has(field)) return `${Number(v)}%`;
  if (field === "quantity") return Number(v) > 0 ? `+${v}` : String(v);
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v));
  if (day) return `${Number(day[3])} ${MONTHS[Number(day[2]) - 1]} ${day[1]}`;
  return WORDS[String(v)] ?? String(v).replace(/_/g, " ");
}

export function describeChange(c: AuditChange): string {
  const label = FIELD[c.field] ?? c.field.replace(/_/g, " ");
  if (c.from === null || c.from === "") return `${label}: ${show(c.field, c.to)}`;
  if (c.to === null || c.to === "") return `${label}: ${show(c.field, c.from)} removed`;
  return `${label}: ${show(c.field, c.from)} → ${show(c.field, c.to)}`;
}

// For a deleted record, say what it was.
export function describeDeleted(changes: AuditChange[]): string {
  return changes.filter((c) => c.field !== "name").slice(0, 5).map((c) => `${FIELD[c.field] ?? c.field.replace(/_/g, " ")} ${show(c.field, c.from)}`).join(", ");
}
