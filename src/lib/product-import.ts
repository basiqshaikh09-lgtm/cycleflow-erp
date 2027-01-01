// Reading a CSV of products: which column is what, and what the cells mean.
export const FIELD_ALIASES: Record<string, string[]> = {
  name: ["name", "product name", "item name", "item", "product"],
  sku: ["sku", "item code", "code", "product code"],
  barcode: ["barcode", "bar code", "ean"],
  category: ["category", "type"],
  brand: ["brand", "make"],
  hsn: ["hsn", "hsn code", "hsn/sac"],
  purchase_price: ["purchase price", "cost", "cost price", "purchase rate", "buy price"],
  selling_price: ["selling price", "sale price", "price", "rate"],
  mrp: ["mrp", "max retail price"],
  stock: ["stock", "opening stock", "qty", "quantity"],
  min_stock: ["min stock", "minimum stock", "reorder level"],
  gst_rate: ["gst", "gst rate", "tax", "tax rate", "gst%"],
};

const plain = (header: string) => header.toLowerCase().replace(/[_\s]+/g, " ").trim();

// Exact names first, then names that contain the word. Each column is used only once,
// so "price" can never pick the purchase price column for the selling price.
export function guessMapping(headers: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  const used = new Set<string>();
  const take = (field: string, fits: (name: string) => boolean) => {
    if (mapping[field]) return;
    const header = headers.find((h) => !used.has(h) && fits(plain(h)));
    if (header) { mapping[field] = header; used.add(header); }
  };
  for (const [field, names] of Object.entries(FIELD_ALIASES)) take(field, (h) => names.includes(h));
  // the longer, clearer names first: "minimum stock level" is min_stock, not stock
  const order = ["purchase_price", "min_stock", "gst_rate", "hsn", "mrp", "barcode", "sku", "category", "brand", "name", "stock", "selling_price"];
  for (const field of order) take(field, (h) => FIELD_ALIASES[field].some((a) => a.length > 3 && (` ${h} `).includes(` ${a} `)));
  return mapping;
}

// "1,20,000", "₹ 1,200.50" and "Rs. 99" are numbers. An empty cell is null, anything else is NaN.
export function readNumber(cell: unknown): number | null {
  const text = String(cell ?? "").replace(/₹|rs\.?|inr|\/-/gi, "").replace(/[,\s\u00a0]/g, "");
  if (text === "") return null;
  return /^-?\d+(\.\d+)?$|^-?\.\d+$/.test(text) ? Number(text) : NaN;
}

export const GST_CHOICES = [0, 5, 18, 40];

// Only a rate that exists today is taken from the file. Old rates (12%, 28%), an empty cell or any other
// text give null: the person has to choose. CycleFlow never guesses a GST rate.
export function readGst(cell: unknown): { rate: number | null; written: string } {
  const written = String(cell ?? "").replace(/[%\s\u00a0]/g, "").replace(/^gst/i, "");
  const n = /^\d+(\.\d+)?$/.test(written) ? Number(written) : NaN;
  return GST_CHOICES.includes(n) ? { rate: n, written: String(n) } : { rate: null, written: Number.isNaN(n) ? written : String(n) };
}

// A missing selling price: cost plus markup, then GST on top (selling prices include GST).
export function autoPrice(cost: number, markupPercent: number, gstRate: number): number {
  return Math.round(cost * (1 + markupPercent / 100) * (1 + gstRate / 100));
}
