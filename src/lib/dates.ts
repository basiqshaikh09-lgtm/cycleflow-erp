export const IST_TIMEZONE = "Asia/Kolkata";

// Today's date in India as YYYY-MM-DD
export function todayIST(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: IST_TIMEZONE }).format(new Date());
}

export function istStart(date: string): string {
  return `${date}T00:00:00+05:30`;
}

export function istEnd(date: string): string {
  return `${date}T23:59:59.999+05:30`;
}

export function istMonthRange(year: number, month: number) {
  const start = new Date(Date.UTC(year, month - 1, 1) - 19800000).toISOString();
  const end = new Date(Date.UTC(year, month, 1) - 19800000).toISOString();
  return { start, end };
}