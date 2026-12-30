import { formatMoney } from "@/lib/money";

interface SavedItem { name: string | null; quantity: number; unit_price: number }
export interface BillVersion {
  id: string; version: number; reason: string; money_back: number; created_at: string; created_name: string | null;
  saved: { total: number; discount: number; amount_paid: number; amount_due: number; payment_method: string | null; customer: { name?: string } | null; items: SavedItem[] };
}

// The bill as it was before each correction. Nobody can change or delete these.
export default function EarlierVersions({ versions }: { versions: BillVersion[] }) {
  if (versions.length === 0) return null;
  return (
    <div className="bg-card border border-border rounded-lg divide-y divide-border">
      <h2 className="p-3 text-sm font-semibold text-foreground">Earlier versions of this bill</h2>
      {versions.map((v) => (
        <details key={v.id} className="p-3 text-xs">
          <summary className="cursor-pointer text-foreground">
            <span className="font-medium">{formatMoney(v.saved.total)}</span> until {new Date(v.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}
            <span className="block text-[11px] text-muted-foreground break-words">Changed by {v.created_name ?? "Unknown"}. Reason: {v.reason}{Number(v.money_back) > 0 ? `. ${formatMoney(v.money_back)} given back` : ""}</span>
          </summary>
          <div className="mt-2 space-y-1 text-muted-foreground">
            <p>Customer: {v.saved.customer?.name ?? "Walk-in"}</p>
            <table className="w-full">
              <tbody>
                {(v.saved.items ?? []).map((i, n) => (
                  <tr key={n}><td className="py-0.5 pr-2 text-foreground">{i.name ?? "Item"}</td><td className="py-0.5 whitespace-nowrap">{i.quantity} × {formatMoney(i.unit_price)}</td><td className="py-0.5 text-right whitespace-nowrap text-foreground">{formatMoney(i.quantity * i.unit_price)}</td></tr>
                ))}
              </tbody>
            </table>
            {Number(v.saved.discount) > 0 && <p>Discount: {formatMoney(v.saved.discount)}</p>}
            <p>Paid {formatMoney(v.saved.amount_paid)}{v.saved.payment_method ? ` (${v.saved.payment_method.replace(/_/g, " ")})` : ""}, due {formatMoney(v.saved.amount_due)}</p>
          </div>
        </details>
      ))}
    </div>
  );
}
