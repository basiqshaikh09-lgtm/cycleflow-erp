import { cashParts, formatCash } from "@/lib/cash-count";

// How the amount that should be in the drawer was worked out.
export default function Breakdown({ opening, expected, parts, late }: { opening: number; expected: number; parts: unknown; late: number }) {
  return (
    <div className="space-y-2">
      <table className="w-full text-xs">
        <tbody>
          <tr><td className="py-1 text-muted-foreground">Cash at the last count</td><td className="py-1 text-right text-foreground">{formatCash(opening)}</td></tr>
          {cashParts(parts).map((p) => (
            <tr key={p.key}>
              <td className="py-1 text-muted-foreground">{p.label}</td>
              <td className="py-1 text-right text-foreground">{p.amount > 0 ? "+" : ""}{formatCash(p.amount)}</td>
            </tr>
          ))}
          <tr className="border-t border-border font-semibold"><td className="py-1.5 text-foreground">Should be in the drawer</td><td className="py-1.5 text-right text-foreground">{formatCash(expected)}</td></tr>
        </tbody>
      </table>
      {Math.abs(late) >= 1 && (
        <p className="text-[11px] text-muted-foreground">
          {formatCash(Math.abs(late))} was entered later for a day that was already counted. It is left out here, and may explain why that day was {late < 0 ? "short" : "extra"}.
        </p>
      )}
    </div>
  );
}
