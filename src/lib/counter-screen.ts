// The counter screen: a spare phone or second monitor facing the customer that shows the UPI QR.
// The billing computer saves what to show in the database, then sends an empty "poke" so the phone
// looks at once. The poke carries no data, so a false one can never change the amount or the UPI ID.
// If pokes do not get through, the phone still looks by itself every few seconds.

export type CounterState = { state: "idle" } | { state: "pay"; amount: number } | { state: "thanks" };

export interface CounterView {
  id: string;
  shop: string;
  state: "idle" | "pay" | "thanks";
  amount?: number;
  upi_id?: string;
}

export const LOOK_FAST = 2500; // ms between looks until pokes are known to work
export const LOOK_SLOW = 10000;
export const OFFLINE_AFTER = 12000; // no answer for this long: hide the QR, it may be out of date
export const THANKS_FOR = 8000;

export const counterTopic = (screenId: string) => `counter:${screenId}`;
export const viewKey = (v: CounterView | null) => (v ? `${v.state}|${v.amount ?? ""}|${v.upi_id ?? ""}` : "");

// The code comes after # in the link: browsers never send that part to any server.
export function tokenFromHash(hash: string): string | null {
  const t = hash.replace(/^#/, "").trim();
  return /^[0-9a-f]{64}$/.test(t) ? t : null;
}

// What the phone shows. `now`, `lastAnswer` and `thanksSince` are in ms.
export function whatToShow(view: CounterView | null, now: number, lastAnswer: number, thanksSince: number): "offline" | "pay" | "thanks" | "idle" {
  if (now - lastAnswer > OFFLINE_AFTER) return "offline";
  if (view?.state === "pay" && Number(view.amount) > 0 && view.upi_id) return "pay";
  if (view?.state === "thanks" && now - thanksSince < THANKS_FOR) return "thanks";
  return "idle";
}

// Which screen belongs to this billing computer (this browser only, per shop).
const KEY = "counter-screen:";
export function getMyScreen(orgId: string): string | null {
  try { return window.localStorage.getItem(KEY + orgId); } catch { return null; }
}
export function setMyScreen(orgId: string, id: string | null) {
  try { if (id) window.localStorage.setItem(KEY + orgId, id); else window.localStorage.removeItem(KEY + orgId); } catch { /* storage blocked: works until the page is closed */ }
}
