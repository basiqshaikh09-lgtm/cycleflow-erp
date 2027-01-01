import { addDays } from "./dates";

export const PERIODS = ["day", "week", "month", "year"] as const;
export type Period = (typeof PERIODS)[number];

export interface RevenueRow { start: string; bills: number; sales: number; returns: number; letOff: number; revenue: number; kept: number }

export function toPeriod(v: string | undefined): Period {
  return (PERIODS as readonly string[]).includes(v ?? "") ? (v as Period) : "week";
}

export function toDay(v: string | undefined): string | null {
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && addDays(v, 0) === v ? v : null;
}

// Turns the database answer (get_revenue) into numbers, skipping anything malformed.
export function toRevenueRows(data: unknown): RevenueRow[] {
  if (!Array.isArray(data)) return [];
  return data.filter((r: any) => r && typeof r.start === "string").map((r: any) => ({
    start: r.start, bills: Number(r.bills) || 0, sales: Number(r.sales) || 0, returns: Number(r.returns) || 0, letOff: Number(r.let_off) || 0, revenue: Number(r.revenue) || 0,
    kept: Number(r.kept ?? r.sales) || 0, // the bills of that time less what was later written off on them
  }));
}

// The last day of the period that starts on this day. A year is a financial year, April to March.
export function periodEnd(by: Period, start: string): string {
  if (by === "day") return start;
  if (by === "week") return addDays(start, 6);
  const [y, m] = start.split("-").map(Number);
  return addDays(by === "month" ? `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01` : `${y + 1}-04-01`, -1);
}

const show = (day: string, o: Intl.DateTimeFormatOptions) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", ...o });

export function periodName(by: Period, start: string): string {
  if (by === "day") return show(start, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  if (by === "week") return `${show(start, { day: "numeric", month: "short" })} to ${show(addDays(start, 6), { day: "numeric", month: "short", year: "numeric" })}`;
  if (by === "month") return show(start, { month: "long", year: "numeric" });
  const y = Number(start.slice(0, 4));
  return `April ${y} to March ${y + 1}`;
}
