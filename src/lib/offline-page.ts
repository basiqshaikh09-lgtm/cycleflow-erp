"use client";

import { clearSnapshots } from "@/lib/offline-store";

// Asks the service worker (public/sw.js) to keep a copy of the billing page, or to forget it.
const PREFIX = "cf-billing-";

function ask(worker: ServiceWorker, message: object): Promise<boolean> {
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    const t = setTimeout(() => resolve(false), 60000);
    ch.port1.onmessage = (e) => { clearTimeout(t); resolve(e.data === true); };
    worker.postMessage(message, [ch.port2]);
  });
}

// A new copy is needed only for a new version of CycleFlow, another shop or another role.
export async function saveBillingPage(orgId: string, role: string): Promise<void> {
  try {
    if (!("serviceWorker" in navigator) || typeof caches === "undefined") return;
    await navigator.serviceWorker.register("/sw.js");
    const reg = await navigator.serviceWorker.ready;
    const key = `${process.env.NEXT_PUBLIC_BUILD_ID ?? "dev"}-${orgId}-${role}`;
    if (!reg.active || (await caches.has(PREFIX + key) && await (await caches.open(PREFIX + key)).match("/sales/pos"))) return;
    await ask(reg.active, { type: "save-billing", key });
  } catch {
    // blocked by the browser: billing without internet is then not available, everything else works
  }
}

// On log out: products, customers and the page are removed. Bills that are not uploaded yet are NOT.
export async function forgetBillingPage(): Promise<void> {
  await clearSnapshots();
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg?.active) await Promise.race([ask(reg.active, { type: "forget-billing" }), new Promise((r) => setTimeout(r, 2000))]);
  } catch { /* nothing was kept */ }
}
