import { notFound } from "next/navigation";
import { SHOW_CASH_COUNT } from "@/lib/features";

export default function CloseDayLayout({ children }: { children: React.ReactNode }) {
  if (!SHOW_CASH_COUNT) notFound();
  return children;
}
