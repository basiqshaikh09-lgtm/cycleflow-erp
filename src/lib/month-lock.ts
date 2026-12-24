// Month ends as YYYY-MM-DD. All dates here are plain calendar dates, so no time zone is involved.
const NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function monthName(date: string): string {
  const [y, m] = date.split("-").map(Number);
  return `${NAMES[m - 1]} ${y}`;
}

// The last day of each finished month, newest first. `today` is YYYY-MM-DD.
export function monthEnds(today: string, count: number): string[] {
  const [y, m] = today.split("-").map(Number);
  return Array.from({ length: count }, (_, i) => new Date(Date.UTC(y, m - 1 - i, 0)).toISOString().slice(0, 10));
}
