// ?page=abc, ?page=-1 and ?page=1.5 all mean a real page number
export function toPage(value: string | undefined): number {
  return Math.max(1, Math.floor(Number(value ?? "1")) || 1);
}
