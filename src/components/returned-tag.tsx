import type { ReturnState } from "@/lib/returns";

export default function ReturnedTag({ state }: { state: ReturnState }) {
  if (state === "none") return null;
  return (
    <span className="inline-block whitespace-nowrap rounded-full border border-amber-600/60 bg-amber-50 dark:bg-amber-950/30 px-2 py-0.5 text-[10px] font-medium text-foreground">
      {state === "all" ? "Returned" : "Part returned"}
    </span>
  );
}
