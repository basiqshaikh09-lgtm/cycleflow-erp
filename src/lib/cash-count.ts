// Day-end cash count: words and small sums for the screens. The amount that should be in the
// drawer is always worked out in the database (save_cash_count), never here.
export const NOTES = [500, 200, 100, 50, 20, 10] as const;

export const MOVE_KINDS = [
  { value: "to_bank", label: "Put in the bank", out: true },
  { value: "owner_took", label: "Owner took cash", out: true },
  { value: "repair", label: "Repair cash received", out: false },
  { value: "from_bank", label: "Taken from the bank", out: false },
  { value: "owner_added", label: "Owner added cash", out: false },
] as const;

export function moveKind(value: string): { label: string; out: boolean } {
  return MOVE_KINDS.find((k) => k.value === value) ?? { label: value.replace(/_/g, " "), out: false };
}

// in the order they are shown
const PARTS: [string, string][] = [
  ["sales", "Cash sales"],
  ["dues", "Dues collected in cash"],
  ["repair", "Repair cash"],
  ["owner_added", "Owner added cash"],
  ["from_bank", "Taken from the bank"],
  ["supplier_refunds", "Cash back from suppliers"],
  ["expenses", "Cash expenses"],
  ["suppliers", "Paid to suppliers in cash"],
  ["refunds", "Refunds to customers"],
  ["to_bank", "Put in the bank"],
  ["owner_took", "Owner took cash"],
  ["other", "Other cash entries"],
];

export interface CashPart { key: string; label: string; amount: number }

export function cashParts(parts: unknown): CashPart[] {
  if (!parts || typeof parts !== "object") return [];
  const p = parts as Record<string, unknown>;
  return PARTS.map(([key, label]) => ({ key, label, amount: Number(p[key] ?? 0) || 0 })).filter((x) => Math.abs(x.amount) >= 0.01);
}

// "12" -> 12, "" -> 0, anything else -> null (not a whole number of notes)
export function noteCount(text: string): number | null {
  const s = text.trim();
  if (s === "") return 0;
  return /^\d{1,6}$/.test(s) ? Number(s) : null;
}

export function coinsAmount(text: string): number | null {
  const s = text.trim();
  if (s === "") return 0;
  return /^\d{1,8}(\.\d{0,2})?$/.test(s) ? Number(s) : null;
}

export function drawerTotal(notes: Record<string, string>, coins: string): number | null {
  let paise = 0;
  for (const n of NOTES) {
    const c = noteCount(notes[n] ?? "");
    if (c === null) return null;
    paise += n * c * 100;
  }
  const extra = coinsAmount(coins);
  return extra === null ? null : (paise + Math.round(extra * 100)) / 100;
}

// Cash is shown with paise only when there are some.
export function formatCash(value: number | string | null | undefined): string {
  const paise = Math.round((Number(value ?? 0) || 0) * 100);
  const text = (Math.abs(paise) / 100).toLocaleString("en-IN", paise % 100 === 0 ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${paise < 0 ? "-" : ""}₹${text}`;
}

export type Verdict = { kind: "start" | "ok" | "short" | "extra"; text: string };

// Less than one rupee is only rounding.
export function verdict(difference: number | string | null | undefined): Verdict {
  if (difference === null || difference === undefined) return { kind: "start", text: "Starting point" };
  const d = Number(difference) || 0;
  if (Math.abs(d) < 1) return { kind: "ok", text: "Matches" };
  return d < 0 ? { kind: "short", text: `Short by ${formatCash(-d)}` } : { kind: "extra", text: `Extra ${formatCash(d)}` };
}

export const VERDICT_COLOR: Record<Verdict["kind"], string> = {
  start: "text-foreground",
  ok: "text-green-600",
  short: "text-red-600",
  extra: "text-amber-600",
};
