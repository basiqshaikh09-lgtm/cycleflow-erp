"use client";

// What this computer keeps for billing without internet (in the browser's own database, IndexedDB):
//   snapshot: products, customers and shop details, per shop. Cleared when someone logs out.
//   bills:    bills that are not uploaded yet. NEVER cleared, only removed after the database has them.
import { useEffect, useState } from "react";
import { deviceCode, slipNumber, type OfflineBill } from "@/lib/offline-bill";

export interface ShopInfo { name: string; upi_id: string | null; address: string | null; phone: string | null }
export interface Snapshot { orgId: string; takenAt: number; products: any[]; customers: any[]; shop: ShopInfo }

const NAME = "cycleflow-billing";
let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (!opening) {
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open(NAME, 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore("snapshot", { keyPath: "orgId" });
        r.result.createObjectStore("bills", { keyPath: "id" });
        r.result.createObjectStore("meta");
      };
      r.onsuccess = () => {
        r.result.onclose = () => { opening = null; };
        r.result.onversionchange = () => { r.result.close(); opening = null; };
        resolve(r.result);
      };
      r.onerror = () => reject(r.error);
      r.onblocked = () => reject(new Error("The browser's storage is busy."));
    }).catch((e) => { opening = null; throw e; });
  }
  return opening;
}

// Resolves only when the browser says the change is really written.
async function run<T>(stores: string[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode, mode === "readwrite" ? { durability: "strict" } : undefined);
    const req = work(tx);
    tx.oncomplete = () => resolve(req ? req.result : undefined);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Not saved."));
  });
}

export async function getSnapshot(orgId: string): Promise<Snapshot | null> {
  try {
    return ((await run<Snapshot>(["snapshot"], "readonly", (tx) => tx.objectStore("snapshot").get(orgId))) as Snapshot | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function saveSnapshot(s: Snapshot): Promise<void> {
  try { await run(["snapshot"], "readwrite", (tx) => { tx.objectStore("snapshot").put(s); }); } catch { /* storage blocked: billing online still works */ }
}

export async function clearSnapshots(): Promise<void> {
  try { await run(["snapshot"], "readwrite", (tx) => { tx.objectStore("snapshot").clear(); }); } catch { /* nothing was kept */ }
}

export async function listBills(): Promise<OfflineBill[]> {
  try {
    const all = (await run<OfflineBill[]>(["bills"], "readonly", (tx) => tx.objectStore("bills").getAll())) as OfflineBill[] | undefined;
    return (all ?? []).sort((a, b) => (a.madeAt < b.madeAt ? -1 : 1));
  } catch {
    return [];
  }
}

// The slip number and the bill are written together, so a number is never used twice on this computer.
export async function addBill(bill: Omit<OfflineBill, "slipNo">): Promise<OfflineBill> {
  const db = await open();
  const saved = await new Promise<OfflineBill>((resolve, reject) => {
    const tx = db.transaction(["bills", "meta"], "readwrite", { durability: "strict" });
    const meta = tx.objectStore("meta");
    const bills = tx.objectStore("bills");
    let done: OfflineBill;
    const have = bills.get(bill.id); // pressed twice: keep the first
    have.onsuccess = () => {
      if (have.result) { done = have.result; return; }
      const dev = meta.get("device");
      dev.onsuccess = () => {
        const device = (dev.result as { code: string; last: number } | undefined) ?? { code: deviceCode(), last: 0 };
        device.last += 1;
        meta.put(device, "device");
        done = { ...bill, slipNo: slipNumber(device.code, device.last) };
        bills.add(done);
      };
    };
    tx.oncomplete = () => resolve(done);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Not saved."));
  });
  // ask the browser not to clear this by itself when the disk is full
  void navigator.storage?.persist?.().catch(() => false);
  changed();
  return saved;
}

export async function removeBill(id: string): Promise<void> {
  await run(["bills"], "readwrite", (tx) => { tx.objectStore("bills").delete(id); });
  changed();
}

export async function noteProblem(bill: OfflineBill, problem: string | null): Promise<void> {
  if ((bill.problem ?? null) === problem) return;
  await run(["bills"], "readwrite", (tx) => {
    const s = tx.objectStore("bills");
    const r = s.get(bill.id);
    r.onsuccess = () => { if (r.result) s.put({ ...r.result, problem }); };
  });
  changed();
}

// ---- tell every tab when the waiting bills change
const EVENT = "cycleflow-waiting-bills";
let channel: BroadcastChannel | null = null;
function bus(): BroadcastChannel | null {
  if (!channel && typeof BroadcastChannel !== "undefined") {
    channel = new BroadcastChannel(EVENT);
    channel.onmessage = () => window.dispatchEvent(new Event(EVENT));
  }
  return channel;
}
function changed() {
  window.dispatchEvent(new Event(EVENT));
  bus()?.postMessage(1);
}

export function useWaitingBills(): OfflineBill[] {
  const [bills, setBills] = useState<OfflineBill[]>([]);
  useEffect(() => {
    let live = true;
    bus();
    const load = () => { void listBills().then((b) => { if (live) setBills(b); }); };
    load();
    window.addEventListener(EVENT, load);
    return () => { live = false; window.removeEventListener(EVENT, load); };
  }, []);
  return bills;
}
