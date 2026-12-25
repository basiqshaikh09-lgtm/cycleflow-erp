// CycleFlow: opens the billing page when there is no internet.
// Online, everything still comes from the internet: this only steps in when that fails.
const FIXED = "cf-fixed-1";
const BILLING = "/sales/pos";
const PREFIX = "cf-billing-";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(FIXED).then((c) => c.add(new Request("/offline.html", { cache: "reload" }))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("cf-fixed-") && k !== FIXED).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("message", (e) => {
  const m = e.data || {};
  if (m.type === "save-billing") e.waitUntil(saveBilling(String(m.key)).then((ok) => e.ports[0] && e.ports[0].postMessage(ok)));
  if (m.type === "forget-billing") e.waitUntil(forget().then(() => e.ports[0] && e.ports[0].postMessage(true)));
});

async function forget(except) {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== except) await caches.delete(k);
}

// Keeps the billing page together with every file that exact page needs, so they always fit each other.
async function saveBilling(key) {
  const name = PREFIX + key;
  try {
    const page = await fetch(BILLING, { credentials: "include", cache: "no-store", redirect: "manual" });
    if (page.status !== 200) return false; // logged out, or no access
    const html = await page.clone().text();
    const files = new Set();
    const find = (text) => { for (const m of text.matchAll(/\/_next\/static\/[^"'\\\s)<>]+/g)) files.add(m[0].replace(/&amp;/g, "&")); };
    find(html);
    await caches.delete(name);
    const cache = await caches.open(name);
    for (const f of [...files]) {
      const r = await fetch(f);
      if (!r.ok) throw new Error(f);
      if (/\.css(\?|$)/.test(f)) {
        const css = await r.clone().text();
        for (const m of css.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
          if (m[1].startsWith("data:")) continue;
          const u = new URL(m[1], new URL(f, self.location.origin));
          if (u.origin === self.location.origin && !files.has(u.pathname + u.search)) { files.add(u.pathname + u.search); const a = await fetch(u); if (a.ok) await cache.put(u.pathname + u.search, a); }
        }
      }
      await cache.put(f, r);
    }
    await cache.put(BILLING, page); // last: a page without its files is never used
    await forget(name);
    return true;
  } catch {
    await caches.delete(name);
    return false;
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === "navigate") { e.respondWith(openPage(req, url)); return; }
  if (url.pathname.startsWith("/_next/static/")) {
    e.respondWith(caches.match(url.pathname + url.search).then((hit) => hit || fetch(req).catch(async () => (await caches.match(url.pathname, { ignoreSearch: true })) || Response.error())));
  }
});

async function openPage(req, url) {
  const saved = url.pathname === BILLING ? await caches.match(BILLING) : undefined;
  try {
    // with a saved billing page, don't wait forever on a very bad connection
    const res = await (saved ? Promise.race([fetch(req), new Promise((_, no) => setTimeout(() => no(new Error("slow")), 8000))]) : fetch(req));
    if (saved && res.status >= 500) return saved;
    return res;
  } catch {
    return saved || (await caches.match("/offline.html")) || Response.error();
  }
}
